-- Local development seed: client contacts. NEVER run against a hosted project. Needs 08_clients.sql.

-- Contacts. Every client has at least one; Parker Bexley, Quinn Hartwell, Uma Hadley and Harbour
-- Build have two or more. Names, phone numbers, WhatsApp numbers and Messenger links are invented
-- placeholders. The contact methods vary on purpose, so every combination shows in the Clients list:
-- phone only; phone + WhatsApp (same number); phone + WhatsApp (other number); phone + Messenger;
-- all three; and the WhatsApp or Messenger value alone with a different phone.
insert into public.contacts (id, client_id, first_name, last_name, contact_no, whatsapp, messenger_link) values
  -- phone only
  ('e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', 'Sam', 'Newbie', '+1 780 555 0001', null, null),
  -- phone + WhatsApp, same number
  ('e0000000-0000-0000-0000-000000000002', 'd0000000-0000-0000-0000-000000000002', 'Priya', 'Shah', '+1 780 555 0002', '+1 780 555 0002', null),
  -- phone + WhatsApp, other number
  ('e0000000-0000-0000-0000-000000000003', 'd0000000-0000-0000-0000-000000000002', 'Tom', 'Reyes', '+1 587 555 0003', '+1 587 555 0133', null),
  -- phone + Messenger
  ('e0000000-0000-0000-0000-000000000004', 'd0000000-0000-0000-0000-000000000002', 'Lee', 'Chen', '+1 780 555 0004', null, 'https://m.me/lee.chen.0004'),
  -- all three, WhatsApp on another number
  ('e0000000-0000-0000-0000-000000000101', 'e1000000-0000-0000-0000-000000000001', 'Parker', 'Bexley', '+1 780 555 0101', '+1 780 555 0191', 'https://m.me/parker.bexley'),
  -- phone + WhatsApp same number + Messenger
  ('e0000000-0000-0000-0000-000000000102', 'e1000000-0000-0000-0000-000000000001', 'Robin', 'Bexley', '+1 780 555 0102', '+1 780 555 0102', 'https://m.me/robin.bexley'),
  -- phone + Messenger
  ('e0000000-0000-0000-0000-000000000103', 'e1000000-0000-0000-0000-000000000002', 'Drew', 'Stanhope', '+1 780 555 0103', null, 'https://m.me/drew.stanhope'),
  -- phone + WhatsApp, other number
  ('e0000000-0000-0000-0000-000000000104', 'e1000000-0000-0000-0000-000000000003', 'Jules', 'Eastwood', '+1 780 555 0104', '+1 780 555 0144', null),
  -- all three, all different
  ('e0000000-0000-0000-0000-000000000105', 'e1000000-0000-0000-0000-000000000004', 'Quinn', 'Hartwell', '+1 780 555 0105', '+1 780 555 0155', 'https://m.me/quinn.hartwell'),
  -- phone only (second contact of the client)
  ('e0000000-0000-0000-0000-000000000106', 'e1000000-0000-0000-0000-000000000004', 'Casey', 'Morrow', '+1 587 555 0106', null, null),
  -- phone + WhatsApp same number + Messenger
  ('e0000000-0000-0000-0000-000000000107', 'e1000000-0000-0000-0000-000000000007', 'Wren', 'Whitcombe', '+1 780 555 0107', '+1 780 555 0107', 'https://m.me/wren.whitcombe'),
  -- phone + WhatsApp, other number
  ('e0000000-0000-0000-0000-000000000108', 'e1000000-0000-0000-0000-000000000018', 'Marlow', 'Fenwick', '+1 780 555 0108', '+1 780 555 0188', null),
  -- phone + Messenger
  ('e0000000-0000-0000-0000-000000000109', 'e1000000-0000-0000-0000-000000000023', 'Parker', 'Thornbury', '+1 587 555 0109', null, 'https://m.me/parker.thornbury'),
  -- phone + WhatsApp same number + Messenger
  ('e0000000-0000-0000-0000-000000000110', 'e1000000-0000-0000-0000-000000000043', 'Quinn', 'Carver', '+1 780 555 0110', '+1 780 555 0110', 'https://m.me/quinn.carver'),
  -- phone only
  ('e0000000-0000-0000-0000-000000000111', 'e1000000-0000-0000-0000-000000000052', 'Eden', 'Pemberton', '+1 780 555 0111', null, null),
  -- all three, all different
  ('e0000000-0000-0000-0000-000000000112', 'e1000000-0000-0000-0000-000000000124', 'Uma', 'Hadley', '+1 780 555 0112', '+1 780 555 0182', 'https://m.me/uma.hadley'),
  -- phone + WhatsApp same number
  ('e0000000-0000-0000-0000-000000000113', 'e1000000-0000-0000-0000-000000000124', 'Jordan', 'Hadley', '+1 587 555 0113', '+1 587 555 0113', null)
on conflict (id) do nothing;
