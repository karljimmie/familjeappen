-- Lagistik – inköpslistan: antal och kommentar per vara (kör efter 01–08)
alter table shop_items add column if not exists qty text not null default '';
alter table shop_items add column if not exists note text not null default '';
