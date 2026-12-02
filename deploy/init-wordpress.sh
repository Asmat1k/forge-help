#!/bin/sh
set -eu
until [ -f /var/www/html/wordpress/wp-config.php ]; do sleep 2; done
if ! wp core is-installed; then
  wp core install --url="$PUBLIC_URL/wordpress" --title=katyaritm \
    --admin_user=katyaritm --admin_password="$WP_ADMIN_PASSWORD" \
    --admin_email=admin@example.com --skip-email
  wp post update 1 --post_title=katyaritm --post_status=publish
  wp rewrite structure '/%postname%/' --hard
fi
# Существующий сайт не очищается при перезапуске.

cat > .htaccess <<'HTACCESS'
# BEGIN WordPress
RewriteEngine On
RewriteRule .* - [E=HTTP_AUTHORIZATION:%{HTTP:Authorization}]
RewriteBase /wordpress/
RewriteRule ^index\.php$ - [L]
RewriteCond %{REQUEST_FILENAME} !-f
RewriteCond %{REQUEST_FILENAME} !-d
RewriteRule . /wordpress/index.php [L]
# END WordPress
HTACCESS
