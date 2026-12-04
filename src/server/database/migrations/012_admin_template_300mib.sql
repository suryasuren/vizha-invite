-- Raise the private admin PSD source limit from 100 MiB to 300 MiB (600 x 512 KiB parts).
ALTER TABLE admin_template_uploads DROP CONSTRAINT admin_template_uploads_bytes_check;
ALTER TABLE admin_template_uploads ADD CONSTRAINT admin_template_uploads_bytes_check CHECK (bytes BETWEEN 30 AND 314572800);
