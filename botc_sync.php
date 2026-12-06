<?php
/**
 * Blood on the Clocktower - Local & Webserver Real-Time Sync Endpoint (Local LAN / Webserver PHP)
 * Stores room state locally on this webserver so devices on the same server sync offline over LAN
 * or online on this host without cross-talking with other servers.
 */

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('Pragma: no-cache');

$rawRoom = isset($_GET['room']) ? $_GET['room'] : 'town-square-1';
$room = preg_replace('/[^a-zA-Z0-9_-]/', '_', $rawRoom);
if (!$room) {
    $room = 'town-square-1';
}

// Prefer storing state in a writable data directory or system temp directory so zero chmod setup is required
$storageDir = is_writable(__DIR__) ? __DIR__ : sys_get_temp_dir();
$hostKey = isset($_SERVER['HTTP_HOST']) ? preg_replace('/[^a-zA-Z0-9_.-]/', '_', $_SERVER['HTTP_HOST']) : 'default';
$activeTtlMs = 600000; // 10 minutes of inactivity

// List active rooms on this host (and purge rooms inactive > 10 minutes)
if (isset($_GET['list_active'])) {
    $nowMs = round(microtime(true) * 1000);
    $dirs = array_unique([$storageDir, sys_get_temp_dir()]);
    $roomsMap = [];
    foreach ($dirs as $dir) {
        $pattern = $dir . DIRECTORY_SEPARATOR . '.botc_sync_' . $hostKey . '_*.json';
        $files = @glob($pattern);
        if (!is_array($files)) continue;
        $prefix = '.botc_sync_' . $hostKey . '_';
        foreach ($files as $file) {
            if (!is_file($file)) continue;
            $base = basename($file);
            if (strpos($base, $prefix) !== 0 || substr($base, -5) !== '.json') continue;
            $roomName = substr($base, strlen($prefix), -5);
            if ($roomName === '') continue;

            $raw = @file_get_contents($file);
            $d = $raw ? json_decode($raw, true) : null;
            $mtimeMs = ((int)@filemtime($file)) * 1000;
            $lastSeen = is_array($d) ? max((int)($d['lastSeenAt'] ?? 0), (int)($d['updatedAt'] ?? 0), $mtimeMs) : $mtimeMs;

            if (($nowMs - $lastSeen) > $activeTtlMs) {
                @unlink($file);
                continue;
            }

            if (!isset($roomsMap[$roomName]) || $lastSeen > $roomsMap[$roomName]['lastSeenAt']) {
                $playersCount = (is_array($d) && isset($d['state']['players']) && is_array($d['state']['players'])) ? count($d['state']['players']) : 0;
                $phonesCount = (is_array($d) && isset($d['heartbeats']) && is_array($d['heartbeats'])) ? count($d['heartbeats']) : 0;
                $roomsMap[$roomName] = [
                    'room' => $roomName,
                    'hasPassword' => is_array($d) && !empty($d['passwordHash']),
                    'players' => $playersCount,
                    'phones' => $phonesCount,
                    'lastSeenAt' => $lastSeen
                ];
            }
        }
    }
    $rooms = array_values($roomsMap);
    usort($rooms, function ($a, $b) {
        return $b['lastSeenAt'] <=> $a['lastSeenAt'];
    });
    echo json_encode([
        'ok' => true,
        'rooms' => $rooms,
        'ttlMs' => $activeTtlMs
    ]);
    exit;
}

// Handle shared default dashboard layout save/load across machines (?layout=display|grimoire)
if (isset($_GET['layout'])) {
    $layoutPage = preg_replace('/[^a-zA-Z0-9_-]/', '', $_GET['layout']);
    if (!$layoutPage) {
        $layoutPage = 'display';
    }
    $layoutFile = $storageDir . DIRECTORY_SEPARATOR . '.botc_layout_' . $layoutPage . '.json';
    if (!is_writable($storageDir) && $storageDir !== sys_get_temp_dir()) {
        $layoutFile = sys_get_temp_dir() . DIRECTORY_SEPARATOR . '.botc_layout_' . $layoutPage . '.json';
    }

    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        $inputRaw = file_get_contents('php://input');
        $input = $inputRaw ? json_decode($inputRaw, true) : null;
        if (!is_array($input) || !isset($input['layout']) || !is_array($input['layout'])) {
            echo json_encode(['ok' => false, 'error' => 'Invalid layout payload']);
            exit;
        }
        $nowMs = round(microtime(true) * 1000);
        $record = ['layout' => $input['layout'], 'updatedAt' => $nowMs];
        $lfp = @fopen($layoutFile, 'c+');
        if (!$lfp) {
            echo json_encode(['ok' => false, 'error' => 'Unable to write layout file']);
            exit;
        }
        flock($lfp, LOCK_EX);
        ftruncate($lfp, 0);
        rewind($lfp);
        fwrite($lfp, json_encode($record));
        fflush($lfp);
        flock($lfp, LOCK_UN);
        fclose($lfp);
        echo json_encode(['ok' => true, 'layout' => $record['layout'], 'updatedAt' => $nowMs]);
        exit;
    }

    $record = null;
    if (file_exists($layoutFile)) {
        $raw = @file_get_contents($layoutFile);
        $decoded = $raw ? json_decode($raw, true) : null;
        if (is_array($decoded) && isset($decoded['layout']) && is_array($decoded['layout'])) {
            $record = $decoded;
        }
    }
    echo json_encode([
        'ok' => true,
        'layout' => $record ? $record['layout'] : null,
        'updatedAt' => $record ? (int)$record['updatedAt'] : 0
    ]);
    exit;
}

$stateFile = $storageDir . DIRECTORY_SEPARATOR . '.botc_sync_' . $hostKey . '_' . $room . '.json';

function defaultRoomData() {
    return [
        'version' => 0,
        'updatedAt' => 0,
        'lastSeenAt' => 0,
        'senderId' => '',
        'passwordHash' => '',
        'authToken' => '',
        'state' => null,
        'grimoireSecret' => null,
        'heartbeats' => [],
        'whispers' => []
    ];
}

$fp = @fopen($stateFile, 'c+');
if (!$fp) {
    // Fallback to system temp dir if __DIR__ failed to open
    $stateFile = sys_get_temp_dir() . DIRECTORY_SEPARATOR . '.botc_sync_' . $hostKey . '_' . $room . '.json';
    $fp = @fopen($stateFile, 'c+');
}

if (!$fp) {
    echo json_encode(['ok' => false, 'error' => 'Unable to open state storage file']);
    exit;
}

flock($fp, LOCK_EX);

$rawContents = stream_get_contents($fp);
$data = $rawContents ? json_decode($rawContents, true) : null;
if (!is_array($data)) {
    $data = defaultRoomData();
}
if (!isset($data['heartbeats']) || !is_array($data['heartbeats'])) {
    $data['heartbeats'] = [];
}
if (!isset($data['whispers']) || !is_array($data['whispers'])) {
    $data['whispers'] = [];
}

$nowMs = round(microtime(true) * 1000);

// Prune stale phone heartbeats older than 12 seconds
$heartbeatsChanged = false;
foreach ($data['heartbeats'] as $cid => $hb) {
    $lastSeen = isset($hb['timestamp']) ? $hb['timestamp'] : 0;
    if (($nowMs - $lastSeen) > 12000) {
        unset($data['heartbeats'][$cid]);
        $heartbeatsChanged = true;
    }
}

$method = $_SERVER['REQUEST_METHOD'];
$shouldWrite = $heartbeatsChanged;
$inputRaw = ($method === 'POST') ? file_get_contents('php://input') : '';
$input = ($method === 'POST' && $inputRaw) ? json_decode($inputRaw, true) : null;

$hasPassword = !empty($data['passwordHash']);
$providedAuth = isset($_GET['auth']) ? (string)$_GET['auth'] : (isset($_SERVER['HTTP_X_ROOM_AUTH']) ? (string)$_SERVER['HTTP_X_ROOM_AUTH'] : (is_array($input) && isset($input['auth']) ? (string)$input['auth'] : ''));
$isAuthorized = !$hasPassword || ($providedAuth !== '' && !empty($data['authToken']) && hash_equals((string)$data['authToken'], $providedAuth));

if ($method === 'GET' && !empty($_GET['active']) && $isAuthorized) {
    $prevSeen = isset($data['lastSeenAt']) ? (int)$data['lastSeenAt'] : 0;
    if (($nowMs - $prevSeen) > 15000) {
        $data['lastSeenAt'] = $nowMs;
        $shouldWrite = true;
    }
}

$customResponse = null;

if ($method === 'POST' && is_array($input)) {
    $type = isset($input['type']) ? $input['type'] : '';
    $senderId = isset($input['senderId']) ? $input['senderId'] : '';

    if ($type === 'verify_room_password') {
        $pw = isset($input['password']) ? (string)$input['password'] : '';
        if (!$hasPassword) {
            $customResponse = ['ok' => true, 'authorized' => true, 'hasPassword' => false, 'authToken' => ''];
        } elseif (password_verify($pw, (string)$data['passwordHash'])) {
            if (empty($data['authToken'])) {
                $data['authToken'] = bin2hex(random_bytes(16));
                $shouldWrite = true;
            }
            $data['lastSeenAt'] = $nowMs;
            $shouldWrite = true;
            $customResponse = ['ok' => true, 'authorized' => true, 'hasPassword' => true, 'authToken' => $data['authToken']];
        } else {
            $customResponse = ['ok' => false, 'authorized' => false, 'hasPassword' => true, 'error' => 'Incorrect room password'];
        }
    } elseif ($type === 'set_room_password') {
        if ($hasPassword && !$isAuthorized) {
            $customResponse = ['ok' => false, 'locked' => true, 'hasPassword' => true, 'error' => 'Current room password required'];
        } else {
            $pw = isset($input['password']) ? (string)$input['password'] : '';
            if ($pw === '') {
                $data['passwordHash'] = '';
                $data['authToken'] = '';
                $data['lastSeenAt'] = $nowMs;
                $shouldWrite = true;
                $customResponse = ['ok' => true, 'hasPassword' => false, 'authToken' => ''];
            } else {
                $data['passwordHash'] = password_hash($pw, PASSWORD_DEFAULT);
                $data['authToken'] = bin2hex(random_bytes(16));
                $data['lastSeenAt'] = $nowMs;
                $shouldWrite = true;
                $customResponse = ['ok' => true, 'hasPassword' => true, 'authToken' => $data['authToken']];
            }
        }
    } elseif (!$isAuthorized) {
        $customResponse = ['ok' => false, 'locked' => true, 'hasPassword' => true, 'error' => 'Room password required'];
    } elseif (($type === 'display_sync' || $type === 'grimoire_sync') && isset($input['payload']) && is_array($input['payload'])) {
            $payload = $input['payload'];
            if ($type === 'display_sync' && !isset($payload['grimoireOwnerToken']) && isset($data['state']['grimoireOwnerToken'])) {
                $payload['grimoireOwnerToken'] = $data['state']['grimoireOwnerToken'];
            }
            if ($type === 'display_sync' && !array_key_exists('spyGrimoireSnapshot', $payload) && isset($data['state']['spyGrimoireSnapshot'])) {
                $payload['spyGrimoireSnapshot'] = $data['state']['spyGrimoireSnapshot'];
            }
            if (isset($payload['seatsLocked']) && !$payload['seatsLocked']) {
                $payload['grimoireOwnerToken'] = '';
            }
            $data['state'] = $payload;
            if (isset($payload['grimoireSecret']) && is_array($payload['grimoireSecret'])) {
                $data['grimoireSecret'] = $payload['grimoireSecret'];
            } elseif (isset($payload['seatRoles']) && is_array($payload['seatRoles']) && count($payload['seatRoles']) === 0) {
                $data['grimoireSecret'] = ['seats' => new stdClass(), 'bluffs' => ['', '', ''], 'privateNotes' => ''];
            }
            if (!empty($input['clearWhispers']) || !empty($payload['clearWhispers'])) {
                $data['whispers'] = [];
            }
            $data['version'] = (isset($data['version']) ? (int)$data['version'] : 0) + 1;
            $data['updatedAt'] = $nowMs;
            $data['lastSeenAt'] = $nowMs;
            $data['senderId'] = $senderId;
            $shouldWrite = true;
        } elseif ($type === 'phone_action' && isset($input['payload']) && is_array($input['payload'])) {
            $payload = $input['payload'];
            // If phone sends a targeted seat update, merge that seat into the authoritative players list
            if (!is_array($data['state'])) {
                $data['state'] = $payload;
            } else {
                if (isset($input['seatUpdate']) && is_array($input['seatUpdate'])) {
                    $su = $input['seatUpdate'];
                    $targetId = isset($su['id']) ? (int)$su['id'] : 0;
                    if ($targetId > 0 && isset($data['state']['players']) && is_array($data['state']['players'])) {
                        foreach ($data['state']['players'] as &$p) {
                            if ((int)$p['id'] === $targetId) {
                                if (isset($su['name'])) $p['name'] = $su['name'];
                                if (isset($su['alive'])) $p['alive'] = (bool)$su['alive'];
                                if (array_key_exists('deathReason', $su)) $p['deathReason'] = $su['deathReason'];
                                if (isset($su['hasGhostVote'])) $p['hasGhostVote'] = (bool)$su['hasGhostVote'];
                                break;
                            }
                        }
                        unset($p);
                    }
                } elseif (isset($payload['players']) && is_array($payload['players'])) {
                    $data['state']['players'] = $payload['players'];
                }
                if (isset($input['nominationUpdate']) && is_array($input['nominationUpdate'])) {
                    $data['state']['nomination'] = $input['nominationUpdate'];
                } elseif (isset($input['voteUpdate']) && is_array($input['voteUpdate'])) {
                    $vu = $input['voteUpdate'];
                    $vNomId = isset($vu['nomineeId']) ? (int)$vu['nomineeId'] : 0;
                    $vSeatId = isset($vu['seatId']) ? (string)$vu['seatId'] : '';
                    if ($vNomId > 0 && $vSeatId !== '' && isset($data['state']['nomination']) && (int)($data['state']['nomination']['nomineeId'] ?? 0) === $vNomId) {
                        if (!isset($data['state']['nomination']['votes']) || !is_array($data['state']['nomination']['votes'])) {
                            $data['state']['nomination']['votes'] = [];
                        }
                        if (!empty($vu['voted'])) {
                            $data['state']['nomination']['votes'][$vSeatId] = true;
                        } else {
                            unset($data['state']['nomination']['votes'][$vSeatId]);
                        }
                    }
                } elseif (array_key_exists('nomination', $payload)) {
                    $data['state']['nomination'] = $payload['nomination'];
                }
            }
            $data['version'] = (isset($data['version']) ? (int)$data['version'] : 0) + 1;
            $data['updatedAt'] = $nowMs;
            $data['lastSeenAt'] = $nowMs;
            $data['senderId'] = $senderId;
            $shouldWrite = true;
        } elseif ($type === 'phone_heartbeat' && $senderId) {
            $data['heartbeats'][$senderId] = [
                'seatId' => isset($input['seatId']) ? (int)$input['seatId'] : 1,
                'playerName' => isset($input['playerName']) ? $input['playerName'] : '',
                'alive' => isset($input['alive']) ? (bool)$input['alive'] : true,
                'deathReason' => isset($input['deathReason']) ? $input['deathReason'] : null,
                'hasGhostVote' => isset($input['hasGhostVote']) ? (bool)$input['hasGhostVote'] : true,
                'timestamp' => $nowMs
            ];
            $data['lastSeenAt'] = $nowMs;
            $shouldWrite = true;
        } elseif ($type === 'whisper') {
            $fromSeat = isset($input['fromSeat']) ? (int)$input['fromSeat'] : -1;
            $toSeat = isset($input['toSeat']) ? (int)$input['toSeat'] : -1;
            $text = isset($input['text']) ? trim((string)$input['text']) : '';
            $whispersEnabled = !is_array($data['state']) || !array_key_exists('whispersEnabled', $data['state']) || (bool)$data['state']['whispersEnabled'];
            if ($fromSeat > 0 && !$whispersEnabled) {
                $customResponse = ['ok' => false, 'error' => 'Whispers are currently disabled by the Storyteller'];
            } elseif ($fromSeat >= 0 && $toSeat >= 0 && $fromSeat !== $toSeat && $text !== '') {
                $text = function_exists('mb_substr') ? mb_substr($text, 0, 280, 'UTF-8') : substr($text, 0, 280);
                $entry = [
                    'id' => bin2hex(random_bytes(8)),
                    'fromSeat' => $fromSeat,
                    'toSeat' => $toSeat,
                    'text' => $text,
                    'ts' => $nowMs
                ];
                $data['whispers'][] = $entry;
                if (count($data['whispers']) > 100) {
                    $data['whispers'] = array_slice($data['whispers'], -100);
                }
                $data['version'] = (isset($data['version']) ? (int)$data['version'] : 0) + 1;
                $data['updatedAt'] = $nowMs;
                $data['lastSeenAt'] = $nowMs;
                $data['senderId'] = $senderId;
                $shouldWrite = true;
                $customResponse = ['ok' => true, 'whisper' => $entry];
            } else {
                $customResponse = ['ok' => false, 'error' => 'Invalid whisper payload'];
            }
        } elseif ($type === 'clear_whispers') {
            $data['whispers'] = [];
            $data['version'] = (isset($data['version']) ? (int)$data['version'] : 0) + 1;
            $data['updatedAt'] = $nowMs;
            $data['lastSeenAt'] = $nowMs;
            $data['senderId'] = $senderId;
            $shouldWrite = true;
            $customResponse = ['ok' => true];
        }
}

if ($shouldWrite) {
    ftruncate($fp, 0);
    rewind($fp);
    fwrite($fp, json_encode($data));
    fflush($fp);
}

flock($fp, LOCK_UN);
fclose($fp);

// Opportunistically clean up inactive room state files older than 10 minutes (~5% of POSTs)
if ($method === 'POST' && mt_rand(1, 20) === 1) {
    $dir = dirname($stateFile);
    $cutoff = time() - 600;
    $oldFiles = @glob($dir . DIRECTORY_SEPARATOR . '.botc_sync_' . $hostKey . '_*.json');
    if (is_array($oldFiles)) {
        foreach ($oldFiles as $file) {
            if ($file !== $stateFile && is_file($file) && @filemtime($file) < $cutoff) {
                @unlink($file);
            }
        }
    }
}

if ($customResponse !== null) {
    echo json_encode($customResponse);
    exit;
}

if (!$isAuthorized) {
    echo json_encode([
        'ok' => true,
        'locked' => true,
        'hasPassword' => true,
        'version' => 0,
        'updatedAt' => 0,
        'senderId' => '',
        'state' => null,
        'grimoireSecret' => null,
        'heartbeats' => [],
        'whispers' => []
    ]);
    exit;
}

echo json_encode([
    'ok' => true,
    'locked' => false,
    'hasPassword' => $hasPassword,
    'version' => isset($data['version']) ? (int)$data['version'] : 0,
    'updatedAt' => isset($data['updatedAt']) ? $data['updatedAt'] : 0,
    'senderId' => isset($data['senderId']) ? $data['senderId'] : '',
    'state' => $data['state'],
    'grimoireSecret' => $data['grimoireSecret'],
    'heartbeats' => $data['heartbeats'],
    'whispers' => $data['whispers']
]);
