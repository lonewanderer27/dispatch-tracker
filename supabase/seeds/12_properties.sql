-- Local development seed: client properties. NEVER run against a hosted project.
-- Built from an anonymised copy of The Tidy Team Schedule workbook: every client, address, contact
-- and cleaner name is generated, notes are rewritten, and no phone number or email is kept. Only
-- dates, cleaning types, hours, rates and ratings follow the original.
-- Downsized on 2026-12-03 from 239 clients and 432 jobs to 10 clients (with every job, property,
-- assignment and feedback of theirs) so the demo data is easy to follow.
-- Needs 05_property_types.sql and 08_clients.sql. Fixed ids make it safe to run more than once.

-- Properties (36)
insert into public.properties (id, client_id, property_type_id, sqft, address_line_1, city, province_state, postal_code, country_code)
select v.id::uuid, v.client_id::uuid, pt.id, nullif(v.sqft, '')::double precision, v.address, v.city, v.province, v.postal, v.country
from (values
  ('e2000000-0000-0000-0000-000000000001', 'e1000000-0000-0000-0000-000000000001', 'House', '', '17217 Stonegate Place', 'Edmonton', 'AB', 'T8A 2Z3', 'CA'),
  ('e2000000-0000-0000-0000-000000000002', 'e1000000-0000-0000-0000-000000000002', 'House', '', '21536 Silverton Boulevard', 'Spruce Grove', 'AB', 'T7T 3Y9', 'CA'),
  ('e2000000-0000-0000-0000-000000000003', 'e1000000-0000-0000-0000-000000000003', 'House', '', '6809 Stonegate Court', 'St. Albert', 'AB', 'T7L 7B9', 'CA'),
  ('e2000000-0000-0000-0000-000000000004', 'e1000000-0000-0000-0000-000000000004', 'House', '', '18609 Ravine Way', 'St. Albert', 'AB', 'T2I 3S2', 'CA'),
  ('e2000000-0000-0000-0000-000000000007', 'e1000000-0000-0000-0000-000000000007', 'House', '1500', '23142 Juniper Way', 'Fort Saskatchewan', 'AB', 'T2C 8V1', 'CA'),
  ('e2000000-0000-0000-0000-000000000017', 'e1000000-0000-0000-0000-000000000004', 'House', '', '13423 Birchwood Road', 'Spruce Grove', 'AB', 'T9V 6T4', 'CA'),
  ('e2000000-0000-0000-0000-000000000019', 'e1000000-0000-0000-0000-000000000018', 'House', '', '8651 Birchwood Crescent', 'Edmonton', 'AB', 'T5M 6O3', 'CA'),
  ('e2000000-0000-0000-0000-000000000024', 'e1000000-0000-0000-0000-000000000023', 'House', '', '1796 Aspen Grove Court', 'Leduc', 'AB', 'T0P 2U5', 'CA'),
  ('e2000000-0000-0000-0000-000000000040', 'e1000000-0000-0000-0000-000000000018', 'House', '', '5815 Harbour View Close', 'Leduc', 'AB', 'T5L 9S6', 'CA'),
  ('e2000000-0000-0000-0000-000000000046', 'e1000000-0000-0000-0000-000000000043', 'House', '', '1818 Northgate Place', 'Spruce Grove', 'AB', 'T3M 1D3', 'CA'),
  ('e2000000-0000-0000-0000-000000000055', 'e1000000-0000-0000-0000-000000000052', 'House', '', '15832 Highfield Road', 'St. Albert', 'AB', 'T6H 9U8', 'CA'),
  ('e2000000-0000-0000-0000-000000000059', 'e1000000-0000-0000-0000-000000000004', 'House', '', '18342 Harbour View Boulevard', 'Spruce Grove', 'AB', 'T2W 4Q4', 'CA'),
  ('e2000000-0000-0000-0000-000000000063', 'e1000000-0000-0000-0000-000000000052', 'House', '', '26151 Riverbend Road', 'Spruce Grove', 'AB', 'T8W 3G7', 'CA'),
  ('e2000000-0000-0000-0000-000000000096', 'e1000000-0000-0000-0000-000000000023', 'House', '', '24866 Ravine Street', 'Edmonton', 'AB', 'T7W 3I7', 'CA'),
  ('e2000000-0000-0000-0000-000000000139', 'e1000000-0000-0000-0000-000000000043', 'House', '1000', '16712 Juniper Road', 'Leduc', 'AB', 'T6A 3L5', 'CA'),
  ('e2000000-0000-0000-0000-000000000142', 'e1000000-0000-0000-0000-000000000018', 'House', '', '10107 Summit Road', 'St. Albert', 'AB', 'T5F 5M6', 'CA'),
  ('e2000000-0000-0000-0000-000000000144', 'e1000000-0000-0000-0000-000000000007', 'House', '1600', '13589 Riverbend Road', 'Leduc', 'AB', 'T8Q 3M5', 'CA'),
  ('e2000000-0000-0000-0000-000000000157', 'e1000000-0000-0000-0000-000000000124', 'House', '', '5757 Evergreen Crescent', 'Leduc', 'AB', 'T7L 2E7', 'CA'),
  ('e2000000-0000-0000-0000-000000000178', 'e1000000-0000-0000-0000-000000000004', 'House', '', '4814 Heritage Drive', 'St. Albert', 'AB', 'T9F 7W9', 'CA'),
  ('e2000000-0000-0000-0000-000000000239', 'e1000000-0000-0000-0000-000000000124', 'House', '', '6209 Pine Terrace Drive', 'Edmonton', 'AB', 'T8M 2R3', 'CA'),
  ('e2000000-0000-0000-0000-000000000240', 'e1000000-0000-0000-0000-000000000124', 'House', '', '16386 Copperfield Close', 'Sherwood Park', 'AB', 'T9Q 9D9', 'CA'),
  ('e2000000-0000-0000-0000-000000000261', 'e1000000-0000-0000-0000-000000000124', 'House', '', '26300 Sunrise Court', 'Leduc', 'AB', 'T6N 7D5', 'CA'),
  ('e2000000-0000-0000-0000-000000000263', 'e1000000-0000-0000-0000-000000000124', 'House', '', '4820 Elm Park Way', 'Spruce Grove', 'AB', 'T0Y 8M6', 'CA'),
  ('e2000000-0000-0000-0000-000000000264', 'e1000000-0000-0000-0000-000000000124', 'House', '', '4142 Silverton Place', 'Spruce Grove', 'AB', 'T0Z 3R8', 'CA'),
  ('e2000000-0000-0000-0000-000000000267', 'e1000000-0000-0000-0000-000000000124', 'House', '', '29786 Fairview Court', 'Beaumont', 'AB', 'T0B 8O3', 'CA'),
  ('e2000000-0000-0000-0000-000000000269', 'e1000000-0000-0000-0000-000000000023', 'House', '', '1216 Valleyview Avenue', 'Sherwood Park', 'AB', 'T2W 4I9', 'CA'),
  ('e2000000-0000-0000-0000-000000000270', 'e1000000-0000-0000-0000-000000000124', 'House', '', '17539 Valleyview Boulevard', 'Edmonton', 'AB', 'T4U 9A5', 'CA'),
  ('e2000000-0000-0000-0000-000000000274', 'e1000000-0000-0000-0000-000000000124', 'House', '', '11757 Riverbend Close', 'St. Albert', 'AB', 'T3N 8A3', 'CA'),
  ('e2000000-0000-0000-0000-000000000275', 'e1000000-0000-0000-0000-000000000124', 'House', '', '13976 Birchwood Avenue', 'Spruce Grove', 'AB', 'T0D 1U8', 'CA'),
  ('e2000000-0000-0000-0000-000000000279', 'e1000000-0000-0000-0000-000000000124', 'House', '', '23038 Cedar Hollow Place', 'Edmonton', 'AB', 'T7I 0Z6', 'CA'),
  ('e2000000-0000-0000-0000-000000000282', 'e1000000-0000-0000-0000-000000000124', 'House', '', '27116 Maple Ridge Close', 'Spruce Grove', 'AB', 'T3M 0H4', 'CA'),
  ('e2000000-0000-0000-0000-000000000294', 'e1000000-0000-0000-0000-000000000124', 'House', '', '6642 Riverbend Street', 'Beaumont', 'AB', 'T0W 3P1', 'CA'),
  ('e2000000-0000-0000-0000-000000000300', 'e1000000-0000-0000-0000-000000000124', 'House', '', '15154 Sunrise Place', 'Edmonton', 'AB', 'T9J 7U9', 'CA'),
  ('e2000000-0000-0000-0000-000000000304', 'e1000000-0000-0000-0000-000000000124', 'House', '', '26366 Windermere Way', 'Sherwood Park', 'AB', 'T8Q 5I2', 'CA'),
  ('e2000000-0000-0000-0000-000000000307', 'e1000000-0000-0000-0000-000000000124', 'House', '', '17208 Maple Ridge Street', 'Spruce Grove', 'AB', 'T8K 0N9', 'CA'),
  ('e2000000-0000-0000-0000-000000000313', 'e1000000-0000-0000-0000-000000000124', 'House', '', '5286 Harbour View Place', 'Fort Saskatchewan', 'AB', 'T2Y 4Z0', 'CA')
) as v(id, client_id, ptype, sqft, address, city, province, postal, country)
join public.property_types pt on pt.name = v.ptype
on conflict (id) do nothing;
