-- Closed-set kNN over ONE household's reference images. Never searches other households.
create or replace function public.match_reference_images(
  p_household_id uuid,
  p_embedding vector(1408),
  p_k integer default 20
)
returns table (reference_image_id uuid, strip_id uuid, medicine_id uuid, similarity real)
language sql stable
as $$
  select ri.id, ri.strip_id, s.medicine_id, (1 - (ri.embedding <=> p_embedding))::real as similarity
  from public.reference_images ri
  join public.strips s on s.id = ri.strip_id
  join public.medicines m on m.id = s.medicine_id
  where ri.household_id = p_household_id
    and ri.embedding is not null
    and m.status = 'active'
  order by ri.embedding <=> p_embedding
  limit p_k
$$;

-- Fuzzy catalogue lookup by brand/generic text (pg_trgm).
create or replace function public.match_catalogue(p_query text, p_limit integer default 5)
returns table (id uuid, brand text, generic_name text, salts text[], strength text, form text, manufacturer text, score real)
language sql stable
as $$
  select c.id, c.brand, c.generic_name, c.salts, c.strength, c.form, c.manufacturer,
         similarity(c.search_text, lower(p_query))::real as score
  from public.catalogue_entries c
  where c.review_state in ('seeded', 'approved')
    and c.search_text % lower(p_query)
  order by score desc
  limit p_limit
$$;
