-- Values from "KHJ238 Carbon Chain Data Collection by Stu 04Dec2026.pdf", page 1.
-- Safe to run again: existing rows are updated.
insert into public.emission_factors (source_key, label, unit, factor, reference) values
  ('kwh',          'Grid electricity',      'kg CO2e per kWh',               1.02, 'KHJ238 PDF: EF_Grid'),
  ('png',          'PNG',                   'kg CO2e per SCM',               1.88, 'KHJ238 PDF: EF_PNG'),
  ('lpg',          'LPG',                   'kg CO2e per kg',                2.98, 'KHJ238 PDF: EF_LPG'),
  ('wood',         'Firewood',              'kg CO2e per kg',                1.75, 'KHJ238 PDF: firewood factor'),
  ('petrol',       'Petrol',                'kg CO2e per litre',             2.3,  'KHJ238 PDF: petrol factor'),
  ('diesel',       'Diesel',                'kg CO2e per litre',             2.7,  'KHJ238 PDF: diesel factor'),
  ('cng',          'CNG',                   'kg CO2e per kg',                2.7,  'KHJ238 PDF: EF_CNG'),
  ('solar_yield',  'Solar specific yield',  'kWh per kWp per month',         120,  'KHJ238 PDF: solar offset formula'),
  ('period_months','Assessment period',     'months',                        2,    'KHJ238 PDF: bimonthly basis'),
  ('tree',         'Tree sequestration',    'kg CO2e per tree per 2 months', 5,    'KHJ238 PDF: generalised average for all genus')
on conflict (source_key) do update
  set label = excluded.label,
      unit = excluded.unit,
      factor = excluded.factor,
      reference = excluded.reference;
