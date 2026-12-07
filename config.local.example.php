<?php
/**
 * Configurazione locale delle credenziali (ESCLUSA DA GIT).
 * Copiare questo file in `config.local.php` nella cartella principale sul server
 * (/home/risto114/menu.ristorantelapinetina.it/config.local.php) e inserire le credenziali reali.
 */
if (basename($_SERVER['PHP_SELF'] ?? '') === basename(__FILE__)) {
    http_response_code(403);
    exit('Access Denied');
}

return [
    // Database MySQL
    'DB_HOST' => 'localhost',
    'DB_NAME' => 'risto114_menu',
    'DB_USER' => 'risto114_gestore',
    'DB_PASS_PRIMARY' => 'INSERISCI_NUOVA_PASSWORD_DB',
    'DB_PASS_SECONDARY' => '',
    'DB_CHARSET' => 'utf8mb4',

    // Server SMTP per invio codici 2FA via email
    'SMTP_HOST' => 'mailserver7.vhosting-it.com',
    'SMTP_PORT' => 465,
    'SMTP_USER' => 'info@ristorantelapinetina.it',
    'SMTP_PASS' => 'INSERISCI_NUOVA_PASSWORD_SMTP',
    'SMTP_FROM_EMAIL' => 'info@ristorantelapinetina.it',
    'SMTP_FROM_NAME' => 'Ristorante La Pinetina',

    // Email di fallback per avvisi amministrativi
    'DEFAULT_ADMIN_EMAIL' => 'assistenza@arimediagroup.it',
];
