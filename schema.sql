-- WARNING: This schema is for context only and is not meant to be run.
-- Table order and constraints may not be valid for execution.

CREATE TABLE public.access_codes (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  code_hash bytea NOT NULL UNIQUE,
  name text NOT NULL CHECK (char_length(btrim(name)) >= 1 AND char_length(btrim(name)) <= 40),
  role text NOT NULL CHECK (role = ANY (ARRAY['votante'::text, 'admin'::text])),
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT access_codes_pkey PRIMARY KEY (id)
);
CREATE TABLE public.categories (
  id integer NOT NULL DEFAULT nextval('categories_id_seq'::regclass),
  name text NOT NULL,
  description text,
  sort integer DEFAULT 0,
  CONSTRAINT categories_pkey PRIMARY KEY (id)
);
CREATE TABLE public.pages (
  name text NOT NULL CHECK (name = ANY (ARRAY['votacion_1'::text, 'resultado_1'::text, 'votacion_2'::text, 'resultado_2'::text])),
  enabled boolean NOT NULL DEFAULT false,
  CONSTRAINT pages_pkey PRIMARY KEY (name)
);
CREATE TABLE public.nominations (
  id bigint NOT NULL DEFAULT nextval('nominations_id_seq'::regclass),
  category_id integer NOT NULL,
  user_id uuid NOT NULL,
  nominee text NOT NULL CHECK (char_length(btrim(nominee)) >= 1 AND char_length(btrim(nominee)) <= 80),
  key text DEFAULT lower(btrim(nominee)),
  CONSTRAINT nominations_pkey PRIMARY KEY (id),
  CONSTRAINT nominations_category_id_fkey FOREIGN KEY (category_id) REFERENCES public.categories(id),
  CONSTRAINT nominations_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.access_codes(id)
);
CREATE TABLE public.finalists (
  id integer NOT NULL DEFAULT nextval('finalists_id_seq'::regclass),
  category_id integer NOT NULL,
  name text NOT NULL CHECK (char_length(btrim(name)) >= 1 AND char_length(btrim(name)) <= 80),
  CONSTRAINT finalists_pkey PRIMARY KEY (id),
  CONSTRAINT finalists_category_id_fkey FOREIGN KEY (category_id) REFERENCES public.categories(id)
);
CREATE TABLE public.votes (
  user_id uuid NOT NULL,
  category_id integer NOT NULL,
  finalist_id integer NOT NULL,
  CONSTRAINT votes_pkey PRIMARY KEY (user_id, category_id),
  CONSTRAINT votes_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.access_codes(id),
  CONSTRAINT votes_category_id_fkey FOREIGN KEY (category_id) REFERENCES public.categories(id),
  CONSTRAINT votes_finalist_id_fkey FOREIGN KEY (finalist_id) REFERENCES public.finalists(id)
);
