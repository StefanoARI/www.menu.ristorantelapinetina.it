<?php
/**
 * Ristorante La Pinetina - Admin Backend & Menu Manager
 * URL: http://menu.ristorantelapinetina.it/admin.php
 */
$isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
    || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
session_set_cookie_params([
    'lifetime' => 86400,
    'path' => '/',
    'secure' => $isHttps,
    'httponly' => true,
    'samesite' => 'Lax'
]);
session_start();

header("X-Frame-Options: DENY");
header("Content-Security-Policy: frame-ancestors 'none';");
header("X-Content-Type-Options: nosniff");
header("Referrer-Policy: strict-origin-when-cross-origin");

require_once 'db.php';

if (empty($_SESSION['csrf_token'])) {
    $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
}

function sendAdmin2faMail($to, $subject, $messageHtml) {
    $cfg = getAppConfig();
    $to = str_replace(["\r", "\n"], '', $to);
    $subject = str_replace(["\r", "\n"], '', $subject);
    $smtpServer = $cfg['SMTP_HOST'] ?? (getenv('SMTP_HOST') ?: '');
    $port = (int)($cfg['SMTP_PORT'] ?? (getenv('SMTP_PORT') ?: 465));
    $username = $cfg['SMTP_USER'] ?? (getenv('SMTP_USER') ?: '');
    $password = $cfg['SMTP_PASS'] ?? (getenv('SMTP_PASS') ?: '');
    $fromEmail = $cfg['SMTP_FROM_EMAIL'] ?? ($username ?: 'no-reply@ristorantelapinetina.it');
    $fromName = $cfg['SMTP_FROM_NAME'] ?? 'Ristorante La Pinetina';

    $timeout = 10;
    $socket = (!empty($smtpServer) && !empty($username) && !empty($password))
        ? @fsockopen("ssl://" . $smtpServer, $port, $errno, $errstr, $timeout)
        : false;
    if (!$socket) {
        $headers = "MIME-Version: 1.0\r\nContent-type:text/html;charset=UTF-8\r\nFrom: " . $fromEmail . "\r\n";
        return @mail($to, $subject, $messageHtml, $headers);
    }

    $read = function() use ($socket) {
        $data = "";
        while ($str = fgets($socket, 515)) {
            $data .= $str;
            if (substr($str, 3, 1) == " ") break;
        }
        return $data;
    };
    $write = function($cmd) use ($socket) {
        fputs($socket, $cmd . "\r\n");
    };

    $read();
    $write("EHLO " . ($_SERVER['SERVER_NAME'] ?? 'localhost'));
    $read();
    $write("AUTH LOGIN");
    $read();
    $write(base64_encode($username));
    $read();
    $write(base64_encode($password));
    $read();
    $write("MAIL FROM: <" . $username . ">");
    $read();
    $write("RCPT TO: <" . $to . ">");
    $read();
    $write("DATA");
    $read();

    $headers = "From: \"" . str_replace(["\r", "\n", '"'], '', $fromName) . "\" <" . $fromEmail . ">\r\n";
    $headers .= "To: <" . $to . ">\r\n";
    $headers .= "Subject: " . $subject . "\r\n";
    $headers .= "MIME-Version: 1.0\r\n";
    $headers .= "Content-Type: text/html; charset=UTF-8\r\n";

    $write($headers . "\r\n" . $messageHtml . "\r\n.");
    $read();
    $write("QUIT");
    $read();
    fclose($socket);
    return true;
}

function maskEmailAddress($email) {
    $parts = explode('@', $email, 2);
    if (count($parts) !== 2) return '***';
    $local = $parts[0];
    $prefix = strlen($local) > 2 ? substr($local, 0, 2) : substr($local, 0, 1);
    return $prefix . '***@' . $parts[1];
}

$error = '';
$success = '';

// Gestione Login / Auth 2FA
if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['action'])) {
    $csrf = $_POST['csrf_token'] ?? '';
    if (!hash_equals($_SESSION['csrf_token'], $csrf)) {
        $error = 'Richiesta non valida (CSRF). Ricarica la pagina.';
    } elseif ($_POST['action'] === 'login') {
        $username = trim($_POST['username'] ?? '');
        $password = trim($_POST['password'] ?? '');

        $cfg = getAppConfig();
        $fallbackPasswords = (isset($cfg['ADMIN_FALLBACK_PASSWORDS']) && is_array($cfg['ADMIN_FALLBACK_PASSWORDS']))
            ? $cfg['ADMIN_FALLBACK_PASSWORDS']
            : [];
        $allowedUsers = ['assistenza@arimediagroup.it', 'risto114_gestore', 'gestore', 'admin'];
        $cleanUser = strtolower($username);
        $isValid = false;
        $targetEmail = $cfg['DEFAULT_ADMIN_EMAIL'] ?? 'assistenza@arimediagroup.it';

        try {
            $pdo = getDBConnection();
            $stmt = $pdo->prepare("SELECT * FROM admin_users WHERE LOWER(username) = ? OR LOWER(email) = ?");
            $stmt->execute([$cleanUser, $cleanUser]);
            $u = $stmt->fetch();
            if ($u) {
                if (!empty($u['email'])) $targetEmail = $u['email'];
                if ((!empty($u['password_hash']) && password_verify($password, $u['password_hash'])) || (!empty($fallbackPasswords) && in_array($password, $fallbackPasswords, true))) {
                    $isValid = true;
                }
            } else if (in_array($cleanUser, $allowedUsers) && !empty($fallbackPasswords) && in_array($password, $fallbackPasswords, true)) {
                $isValid = true;
            }
        } catch (Exception $e) {
            error_log("Admin login error: " . $e->getMessage());
            if (in_array($cleanUser, $allowedUsers) && !empty($fallbackPasswords) && in_array($password, $fallbackPasswords, true)) {
                $isValid = true;
            }
        }

        if ($isValid) {
            $code = strval(random_int(100000, 999999));
            $_SESSION['temp_user'] = $username;
            $_SESSION['code_2fa'] = $code;
            $_SESSION['code_expires'] = time() + 900;
            $_SESSION['code_2fa_attempts'] = 0;
            $_SESSION['target_email'] = $targetEmail;

            $emailBody = '<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 25px; border: 1px solid #e5e7eb; border-radius: 12px; background-color: #ffffff;">'
                . '<h2 style="color: #27684a; margin-top: 0;">Ristorante La Pinetina</h2>'
                . '<p>Codice di verifica 2FA per l\'accesso a admin.php:</p>'
                . '<div style="font-size: 32px; font-weight: bold; color: #27684a; letter-spacing: 6px; margin: 20px 0; padding: 15px; background: #f0fdf4; border: 2px dashed #27684a; text-align: center; border-radius: 10px;">'
                . htmlspecialchars($code)
                . '</div><p style="font-size: 13px; color: #6b7280;">Valido per 15 minuti.</p></div>';
            sendAdmin2faMail($targetEmail, "Codice di Verifica 2FA: " . $code . " - Ristorante La Pinetina", $emailBody);

            header('Location: admin.php?step=2fa');
            exit;
        } else {
            $error = 'Credenziali non valide.';
        }
    } elseif ($_POST['action'] === 'verify_2fa') {
        $entered_code = trim($_POST['code_2fa'] ?? '');
        $_SESSION['code_2fa_attempts'] = ($_SESSION['code_2fa_attempts'] ?? 0) + 1;
        if ($_SESSION['code_2fa_attempts'] > 5) {
            unset($_SESSION['code_2fa'], $_SESSION['code_expires'], $_SESSION['code_2fa_attempts']);
            $error = 'Troppi tentativi errati. Effettua nuovamente il login.';
        } elseif (isset($_SESSION['code_2fa'], $_SESSION['code_expires']) && time() < $_SESSION['code_expires'] && hash_equals((string)$_SESSION['code_2fa'], $entered_code)) {
            session_regenerate_id(true);
            $_SESSION['is_logged_in'] = true;
            $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
            unset($_SESSION['code_2fa'], $_SESSION['code_expires'], $_SESSION['code_2fa_attempts']);
            header('Location: admin.php');
            exit;
        } else {
            $error = 'Codice 2FA errato o scaduto.';
        }
    }
}

if (isset($_GET['logout'])) {
    $_SESSION = [];
    if (ini_get("session.use_cookies")) {
        $params = session_get_cookie_params();
        setcookie(session_name(), '', time() - 42000, $params["path"], $params["domain"], $params["secure"], $params["httponly"]);
    }
    session_destroy();
    header('Location: admin.php');
    exit;
}

$is_logged = isset($_SESSION['is_logged_in']) && $_SESSION['is_logged_in'] === true;
$step = isset($_GET['step']) ? $_GET['step'] : 'dashboard';

// Connessione DB per recupero menù SOLO se loggati
$menus = [];
if ($is_logged) {
    try {
        $pdo = getDBConnection();
        $stmt = $pdo->query("SELECT * FROM menus");
        $menus = $stmt->fetchAll();
    } catch (Exception $e) {
        error_log("Admin menu load error: " . $e->getMessage());
        $error = "Impossibile caricare i menù dal database.";
    }
}
?>
<!DOCTYPE html>
<html lang="it">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Area Riservata Gestore | Ristorante La Pinetina</title>
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;600;700&family=Inter:wght@300;400;500;600&display=swap" rel="stylesheet">
    <style>
        :root { --pinetina-green: #27684a; --pinetina-dark: #111827; }
        body { font-family: 'Inter', sans-serif; color: var(--pinetina-dark); background-color: #fcfbf9; margin: 0; padding: 0; }
        h1, h2, h3, .font-serif { font-family: 'Cormorant Garamond', Georgia, serif; }
        .container { max-width: 900px; margin: 0 auto; padding: 40px 20px; }
        .card { background: white; border-radius: 16px; padding: 30px; box-shadow: 0 4px 20px rgba(0,0,0,0.05); border: 1px solid #e5e7eb; margin-bottom: 25px; }
        .btn { background: var(--pinetina-green); color: white; border: none; padding: 12px 24px; border-radius: 8px; font-weight: 600; cursor: pointer; text-decoration: none; display: inline-block; }
        .btn:hover { background: #1e5239; }
        .input-field { width: 100%; padding: 12px; border: 1px solid #d1d5db; border-radius: 8px; margin-bottom: 15px; box-sizing: border-box; }
        .alert-error { background: #fee2e2; color: #b91c1c; padding: 12px; border-radius: 8px; margin-bottom: 15px; font-size: 0.9rem; }
        .alert-success { background: #d1fae5; color: #065f46; padding: 12px; border-radius: 8px; margin-bottom: 15px; font-size: 0.9rem; }
    </style>
</head>
<body>
    <div class="container">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 30px; border-bottom: 2px solid var(--pinetina-green); padding-bottom: 15px;">
            <div>
                <span style="font-size: 0.85rem; text-transform: uppercase; letter-spacing: 2px; color: #666;">Ristorante La Pinetina</span>
                <h1 style="margin: 0; color: var(--pinetina-green); font-size: 2.2rem;">Pannello di Controllo</h1>
            </div>
            <?php if ($is_logged): ?>
                <a href="admin.php?logout=1" class="btn" style="background: #ef4444;">Esci</a>
            <?php endif; ?>
        </div>

        <?php if (!empty($error)): ?>
            <div class="alert-error"><?php echo htmlspecialchars($error); ?></div>
        <?php endif; ?>

        <?php if (!$is_logged): ?>
            <?php if ($step === '2fa'): ?>
                <div class="card" style="max-width: 450px; margin: 0 auto;">
                    <h2 style="margin-top: 0; color: var(--pinetina-green);">Autenticazione a 2 Fattori</h2>
                    <p style="color: #555; font-size: 0.95rem;">Abbiamo inviato un codice di sicurezza a <strong><?php echo htmlspecialchars(maskEmailAddress($_SESSION['target_email'] ?? '')); ?></strong>.</p>

                    <form method="POST">
                        <input type="hidden" name="action" value="verify_2fa">
                        <input type="hidden" name="csrf_token" value="<?php echo htmlspecialchars($_SESSION['csrf_token']); ?>">
                        <label style="display: block; font-weight: 500; margin-bottom: 5px;">Inserisci Codice a 6 cifre</label>
                        <input type="text" name="code_2fa" maxlength="6" class="input-field" placeholder="000000" required style="text-align: center; font-size: 1.5rem; letter-spacing: 4px;">
                        <button type="submit" class="btn" style="width: 100%;">Verifica Codice</button>
                    </form>
                </div>
            <?php else: ?>
                <div class="card" style="max-width: 450px; margin: 0 auto;">
                    <h2 style="margin-top: 0; color: var(--pinetina-green);">Accesso Gestore</h2>
                    <form method="POST">
                        <input type="hidden" name="action" value="login">
                        <input type="hidden" name="csrf_token" value="<?php echo htmlspecialchars($_SESSION['csrf_token']); ?>">
                        <label style="display: block; font-weight: 500; margin-bottom: 5px;">Username</label>
                        <input type="text" name="username" placeholder="Inserisci username o email" autocomplete="username" class="input-field" required>
                        
                        <label style="display: block; font-weight: 500; margin-bottom: 5px;">Password</label>
                        <input type="password" name="password" placeholder="Inserisci la tua password" autocomplete="current-password" class="input-field" required>
                        
                        <button type="submit" class="btn" style="width: 100%;">Accedi con 2FA</button>
                    </form>
                </div>
            <?php endif; ?>
        <?php else: ?>
            <div class="card">
                <h2 style="margin-top: 0; color: var(--pinetina-green);">Benvenuto nell'Area Riservata</h2>
                <p style="color: #555;">Da qui puoi visualizzare i menù presenti sul database MySQL e i codici di incorporamento per il sito ufficiale.</p>
                
                <h3 style="margin-top: 30px;">I Tuoi Menù Attivi</h3>
                <ul style="list-style: none; padding: 0; margin: 0;">
                    <?php foreach ($menus as $m): ?>
                        <li style="background: #f9fafb; border: 1px solid #e5e7eb; padding: 15px; border-radius: 8px; margin-bottom: 10px; display: flex; justify-content: space-between; align-items: center;">
                            <div>
                                <strong style="font-size: 1.1rem; color: #111;"><?php echo htmlspecialchars($m['title']); ?></strong>
                                <span style="display: block; font-size: 0.85rem; color: #666;">Chiave: <?php echo htmlspecialchars($m['menu_key']); ?> | Slug: <?php echo htmlspecialchars($m['menu_key']); ?></span>
                            </div>
                            <a href="index.php?menu=<?php echo htmlspecialchars($m['menu_key']); ?>" target="_blank" class="btn" style="padding: 8px 16px; font-size: 0.85rem;">Visualizza Pubblico</a>
                        </li>
                    <?php endforeach; ?>
                </ul>

                <h3 style="margin-top: 30px;">Codici d'Incorporamento (Embed) per il Sito Ufficiale</h3>
                <p style="font-size: 0.9rem; color: #555;">Copia il codice sottostante e incollalo nelle pagine ufficiali di <a href="https://ristorantelapinetina.it" target="_blank" style="color: var(--pinetina-green);">ristorantelapinetina.it</a>:</p>
                
                <div style="background: #111827; color: #e5e7eb; padding: 15px; border-radius: 8px; font-family: monospace; font-size: 0.85rem; overflow-x: auto; margin-bottom: 15px;">
                    &lt;iframe src="http://menu.ristorantelapinetina.it/index.php?menu=alla_carta" width="100%" height="800px" style="border:none; border-radius:12px;"&gt;&lt;/iframe&gt;
                </div>
            </div>
        <?php endif; ?>
    </div>
</body>
</html>
