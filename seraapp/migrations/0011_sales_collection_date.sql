-- Paranın tahsil edildiği gün; NULL = tahsil günü henüz girilmedi.
ALTER TABLE sales ADD COLUMN collection_date TEXT;
