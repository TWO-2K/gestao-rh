-- Caminho da versão "maskable" da logo (gerada no servidor a partir da logo
-- enviada, com padding de segurança sobre fundo branco) — usada só como ícone
-- adaptável do PWA instalado (Android/launchers que recortam o ícone num
-- formato). Sem isso o launcher recortaria a logo original, enviada sem essa
-- margem, de forma feia.
alter table public.app_config add column logo_maskable_path text;
