-- =============================================================================
-- schema_script_8.sql — SME (expert) profiles for consultations
--
--   sme_profiles   One public profile per SME user (1:1 with users, like
--                  project_stats ↔ projects). Admins create and verify it;
--                  the SME edits their own bio.
--   sme_services   Which consultation services an SME can take
--                  (e.g. a Lawyer → "Lawyer", a CA → "Chartered Accountant").
--   consultations  A trigger makes sure the SME on a consultation offers that
--                  consultation's service, so a user can't book a Lawyer for a
--                  Chartered Accountant consultation.
--
-- Users pick the SME at checkout: consultations.sme_id (already present) is
-- filled when the booking is created.
--
-- Safe to re-run: every statement is idempotent.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- Verification status (admin-controlled)
--   PENDING   created by an admin, not yet visible to users
--   VERIFIED  credentials checked — shown at checkout and can be booked
--   SUSPENDED hidden from checkout; existing consultations are unaffected
-- -----------------------------------------------------------------------------
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'sme_verification_status') THEN
        CREATE TYPE public.sme_verification_status AS ENUM (
            'PENDING',
            'VERIFIED',
            'SUSPENDED'
        );
    END IF;
END
$$;

-- -----------------------------------------------------------------------------
-- sme_profiles
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.sme_profiles (
    user_id                  uuid                           NOT NULL,

    -- Public profile shown at checkout. SME can edit: headline, bio,
    -- languages, is_accepting_consultations. Everything else is admin-only.
    headline                 character varying(150)         NOT NULL,  -- "Chartered Accountant · Property taxation"
    bio                      text,
    years_of_experience      smallint,
    qualifications           character varying(100)[]       DEFAULT '{}'::character varying[] NOT NULL,  -- {"CA","B.Com"}
    specializations          character varying(100)[]       DEFAULT '{}'::character varying[] NOT NULL,  -- {"Capital gains","TDS on property"}
    languages                character varying(50)[]        DEFAULT '{}'::character varying[] NOT NULL,  -- {"English","Hindi"}
    city                     character varying(150),
    state                    character varying(150),

    -- Professional registration (admin-only, never sent to users)
    registration_authority   character varying(150),        -- "ICAI", "Bar Council of Delhi"
    registration_number      character varying(100),

    -- Admin verification (same shape as project_requests: status + reviewer + time)
    verification_status      public.sme_verification_status DEFAULT 'PENDING'::public.sme_verification_status NOT NULL,
    verified_by              uuid,
    verified_at              timestamp with time zone,

    -- SME can pause new bookings without being hidden or suspended
    is_accepting_consultations boolean                      DEFAULT true NOT NULL,

    created_at               timestamp with time zone       DEFAULT now() NOT NULL,
    updated_at               timestamp with time zone       DEFAULT now() NOT NULL,
    deleted_at               timestamp with time zone,

    CONSTRAINT sme_profiles_pkey PRIMARY KEY (user_id),
    CONSTRAINT fk_sme_profiles_user FOREIGN KEY (user_id)
        REFERENCES public.users(id) ON DELETE CASCADE,
    CONSTRAINT fk_sme_profiles_verified_by FOREIGN KEY (verified_by)
        REFERENCES public.users(id) ON DELETE SET NULL,

    CONSTRAINT chk_sme_profile_headline CHECK (length(TRIM(BOTH FROM headline)) > 0),
    CONSTRAINT chk_sme_profile_bio CHECK (bio IS NULL OR length(bio) <= 3000),
    CONSTRAINT chk_sme_profile_experience CHECK (
        years_of_experience IS NULL OR (years_of_experience >= 0 AND years_of_experience <= 70)
    ),
    CONSTRAINT chk_sme_profile_list_sizes CHECK (
        COALESCE(array_length(qualifications, 1), 0)  <= 10
        AND COALESCE(array_length(specializations, 1), 0) <= 15
        AND COALESCE(array_length(languages, 1), 0)       <= 10
    ),
    -- A VERIFIED profile must record when it was verified
    CONSTRAINT chk_sme_profile_verified CHECK (
        verification_status <> 'VERIFIED'::public.sme_verification_status
        OR verified_at IS NOT NULL
    )
);

-- Checkout listing: verified, accepting, not deleted
CREATE INDEX IF NOT EXISTS idx_sme_profiles_bookable
    ON public.sme_profiles USING btree (verification_status, is_accepting_consultations)
    WHERE (deleted_at IS NULL);

DROP TRIGGER IF EXISTS trg_sme_profiles_updated_at ON public.sme_profiles;
CREATE TRIGGER trg_sme_profiles_updated_at
    BEFORE UPDATE ON public.sme_profiles
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

COMMENT ON TABLE  public.sme_profiles IS 'Public profile of an SME (consultation expert); 1:1 with users.';
COMMENT ON COLUMN public.sme_profiles.registration_number IS 'Professional registration no. — admin-only, never exposed to users.';

-- -----------------------------------------------------------------------------
-- sme_services — which services an SME offers (junction, like knowledge_topic_tags)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.sme_services (
    sme_id      uuid                     NOT NULL,
    service_id  uuid                     NOT NULL,
    created_at  timestamp with time zone DEFAULT now() NOT NULL,

    CONSTRAINT sme_services_pkey PRIMARY KEY (sme_id, service_id),
    CONSTRAINT fk_sme_services_sme FOREIGN KEY (sme_id)
        REFERENCES public.sme_profiles(user_id) ON DELETE CASCADE,
    CONSTRAINT fk_sme_services_service FOREIGN KEY (service_id)
        REFERENCES public.consultation_services(id) ON DELETE CASCADE
);

-- "SMEs for this service" at checkout
CREATE INDEX IF NOT EXISTS idx_sme_services_service
    ON public.sme_services USING btree (service_id);

-- -----------------------------------------------------------------------------
-- consultations: the chosen SME must offer the booked service.
-- Fires only when sme_id / service_id is set or changed, so past consultations
-- keep working even if an SME later stops offering a service.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.enforce_consultation_sme_service() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    IF NEW.sme_id IS NULL THEN
        RETURN NEW;
    END IF;

    IF TG_OP = 'UPDATE'
       AND NEW.sme_id IS NOT DISTINCT FROM OLD.sme_id
       AND NEW.service_id IS NOT DISTINCT FROM OLD.service_id THEN
        RETURN NEW;
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.sme_services s
        WHERE s.sme_id = NEW.sme_id
          AND s.service_id = NEW.service_id
    ) THEN
        RAISE EXCEPTION 'SME % does not offer consultation service %', NEW.sme_id, NEW.service_id
            USING ERRCODE = 'check_violation',
                  CONSTRAINT = 'chk_consultation_sme_service';
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_consultations_sme_service ON public.consultations;
CREATE TRIGGER trg_consultations_sme_service
    BEFORE INSERT OR UPDATE OF sme_id, service_id ON public.consultations
    FOR EACH ROW EXECUTE FUNCTION public.enforce_consultation_sme_service();

-- -----------------------------------------------------------------------------
-- Backfill: give every existing SME-role user a PENDING profile so admins can
-- complete and verify it. No service mapping is guessed — admins set it.
-- -----------------------------------------------------------------------------
INSERT INTO public.sme_profiles (user_id, headline)
SELECT u.id, 'Consultation expert'
FROM public.users u
JOIN public.user_roles ur ON ur.user_id = u.id
JOIN public.roles r      ON r.id = ur.role_id AND r.name = 'SME'
WHERE u.deleted_at IS NULL
ON CONFLICT (user_id) DO NOTHING;

COMMIT;
