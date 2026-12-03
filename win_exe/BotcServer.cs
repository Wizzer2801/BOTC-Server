using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;

namespace BotcStandaloneServer
{
    internal static class Program
    {
        [STAThread]
        private static void Main()
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            var server = new BotcHttpServer();
            if (!server.Start())
            {
                MessageBox.Show(
                    "Unable to bind ports 8080-8090. Please close any conflicting local server and try again.",
                    "BOTC Server",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error
                );
                return;
            }

            Application.Run(new ServerWindow(server));
            server.Stop();
        }
    }

    internal sealed class ServerWindow : Form
    {
        private readonly BotcHttpServer _server;
        private readonly Label _roomsLabel;
        private readonly System.Windows.Forms.Timer _uiTimer;
        private readonly NotifyIcon _trayIcon;
        private readonly string _localUrl;
        private readonly string _lanUrl;
        private bool _trayTipShown;

        public ServerWindow(BotcHttpServer server)
        {
            _server = server;
            Text = "Blood on the Clocktower - Server Status";
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            StartPosition = FormStartPosition.CenterScreen;
            ClientSize = new Size(470, 250);
            BackColor = Color.FromArgb(24, 21, 20);
            ForeColor = Color.FromArgb(231, 229, 228);
            Font = new Font("Segoe UI", 9.5f);

            Icon appIcon = null;
            try { appIcon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch { }
            if (appIcon != null) Icon = appIcon;

            _localUrl = "http://localhost:" + _server.Port + "/";
            string lanIp = BotcHttpServer.GetLocalLanIp();
            _lanUrl = "http://" + (string.IsNullOrEmpty(lanIp) ? "localhost" : lanIp) + ":" + _server.Port + "/";

            var trayMenu = new ContextMenuStrip();
            trayMenu.Items.Add("Open App Window", null, delegate { LaunchAppWindow(_localUrl); });
            trayMenu.Items.Add("Copy Wi-Fi URL", null, delegate { try { Clipboard.SetText(_lanUrl); } catch { } });
            trayMenu.Items.Add("Restore Status Window", null, delegate { RestoreFromTray(); });
            trayMenu.Items.Add(new ToolStripSeparator());
            trayMenu.Items.Add("Stop Server & Exit", null, delegate { Close(); });

            _trayIcon = new NotifyIcon
            {
                Icon = appIcon ?? SystemIcons.Application,
                Text = "BOTC Server Running (Port " + _server.Port + ")",
                ContextMenuStrip = trayMenu,
                Visible = true
            };
            _trayIcon.DoubleClick += delegate { RestoreFromTray(); };

            var title = new Label
            {
                Text = "Blood on the Clocktower - Standalone Server",
                Font = new Font("Segoe UI", 11.5f, FontStyle.Bold),
                ForeColor = Color.FromArgb(251, 191, 36),
                Location = new Point(18, 16),
                AutoSize = true
            };
            Controls.Add(title);

            var sub = new Label
            {
                Text = "Running in memory. Minimize to send to System Tray; Close to stop.",
                ForeColor = Color.FromArgb(168, 162, 158),
                Location = new Point(18, 44),
                AutoSize = true
            };
            Controls.Add(sub);

            var localLbl = new Label
            {
                Text = "This PC:  " + _localUrl,
                Location = new Point(18, 82),
                AutoSize = true
            };
            Controls.Add(localLbl);

            var lanLbl = new Label
            {
                Text = "Wi-Fi / Phones:  " + _lanUrl,
                Font = new Font("Segoe UI", 9.5f, FontStyle.Bold),
                ForeColor = Color.FromArgb(110, 231, 183),
                Location = new Point(18, 108),
                AutoSize = true
            };
            Controls.Add(lanLbl);

            _roomsLabel = new Label
            {
                Text = "Active Rooms: 0   |   Loaded Assets: " + _server.AssetCount,
                ForeColor = Color.FromArgb(214, 211, 209),
                Location = new Point(18, 140),
                AutoSize = true
            };
            Controls.Add(_roomsLabel);

            var openBtn = new Button
            {
                Text = "Open App Window",
                Location = new Point(18, 185),
                Size = new Size(135, 34),
                BackColor = Color.FromArgb(159, 18, 57),
                ForeColor = Color.White,
                FlatStyle = FlatStyle.Flat
            };
            openBtn.FlatAppearance.BorderSize = 0;
            openBtn.Click += delegate { LaunchAppWindow(_localUrl); };
            Controls.Add(openBtn);

            var copyBtn = new Button
            {
                Text = "Copy Wi-Fi URL",
                Location = new Point(165, 185),
                Size = new Size(135, 34),
                BackColor = Color.FromArgb(41, 37, 36),
                ForeColor = Color.White,
                FlatStyle = FlatStyle.Flat
            };
            copyBtn.FlatAppearance.BorderColor = Color.FromArgb(87, 83, 78);
            copyBtn.Click += delegate
            {
                try { Clipboard.SetText(_lanUrl); } catch { }
            };
            Controls.Add(copyBtn);

            var stopBtn = new Button
            {
                Text = "Stop Server",
                Location = new Point(312, 185),
                Size = new Size(135, 34),
                BackColor = Color.FromArgb(68, 64, 60),
                ForeColor = Color.White,
                FlatStyle = FlatStyle.Flat
            };
            stopBtn.FlatAppearance.BorderSize = 0;
            stopBtn.Click += delegate { Close(); };
            Controls.Add(stopBtn);

            _uiTimer = new System.Windows.Forms.Timer { Interval = 2000 };
            _uiTimer.Tick += delegate
            {
                _roomsLabel.Text = "Active Rooms: " + _server.GetActiveRoomCount() + "   |   Loaded Assets: " + _server.AssetCount;
            };
            _uiTimer.Start();

            Resize += delegate
            {
                if (WindowState == FormWindowState.Minimized)
                {
                    ShowInTaskbar = false;
                    Hide();
                    if (!_trayTipShown)
                    {
                        _trayTipShown = true;
                        _trayIcon.ShowBalloonTip(2500, "BOTC Server", "Running in the system tray. Double-click to restore.", ToolTipIcon.Info);
                    }
                }
            };

            Shown += delegate
            {
                LaunchAppWindow(_localUrl);
            };
        }

        private void RestoreFromTray()
        {
            Show();
            ShowInTaskbar = true;
            WindowState = FormWindowState.Normal;
            Activate();
        }

        private static void LaunchAppWindow(string url)
        {
            try
            {
                string profileDir = Path.Combine(Path.GetTempPath(), "botc_app_profile");
                string[] candidates = new[]
                {
                    Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), "Microsoft\\Edge\\Application\\msedge.exe"),
                    Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "Microsoft\\Edge\\Application\\msedge.exe"),
                    Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Microsoft\\Edge\\Application\\msedge.exe"),
                    Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "Google\\Chrome\\Application\\chrome.exe"),
                    Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), "Google\\Chrome\\Application\\chrome.exe")
                };
                foreach (string exe in candidates)
                {
                    if (!string.IsNullOrEmpty(exe) && File.Exists(exe))
                    {
                        System.Diagnostics.Process.Start(exe, "--app=\"" + url + "\" --user-data-dir=\"" + profileDir + "\"");
                        return;
                    }
                }
                System.Diagnostics.Process.Start(url);
            }
            catch { }
        }

        protected override void OnFormClosing(FormClosingEventArgs e)
        {
            if (_uiTimer != null) _uiTimer.Stop();
            if (_trayIcon != null)
            {
                _trayIcon.Visible = false;
                _trayIcon.Dispose();
            }
            base.OnFormClosing(e);
        }
    }

    internal sealed class RoomRecord
    {
        public int Version;
        public long UpdatedAt;
        public long LastSeenAt;
        public string SenderId = "";
        public string PasswordHash = "";
        public string AuthToken = "";
        public Dictionary<string, object> State;
        public Dictionary<string, object> GrimoireSecret;
        public Dictionary<string, Dictionary<string, object>> Heartbeats = new Dictionary<string, Dictionary<string, object>>();
    }

    internal sealed class LayoutRecord
    {
        public Dictionary<string, object> Layout;
        public long UpdatedAt;
    }

    internal sealed class BotcHttpServer
    {
        private const long ActiveTtlMs = 600000;
        private readonly Dictionary<string, byte[]> _assets = new Dictionary<string, byte[]>(StringComparer.OrdinalIgnoreCase);
        private readonly Dictionary<string, RoomRecord> _rooms = new Dictionary<string, RoomRecord>(StringComparer.OrdinalIgnoreCase);
        private readonly Dictionary<string, LayoutRecord> _layouts = new Dictionary<string, LayoutRecord>(StringComparer.OrdinalIgnoreCase);
        private readonly object _syncLock = new object();
        private TcpListener _listener;
        private Thread _acceptThread;
        private volatile bool _running;

        public int Port { get; private set; }
        public int AssetCount { get { return _assets.Count; } }

        public BotcHttpServer()
        {
            LoadEmbeddedZip();
        }

        private void LoadEmbeddedZip()
        {
            var asm = Assembly.GetExecutingAssembly();
            using (var stream = asm.GetManifestResourceStream("BOTC-App.zip"))
            {
                if (stream == null) return;
                using (var archive = new ZipArchive(stream, ZipArchiveMode.Read))
                {
                    foreach (var entry in archive.Entries)
                    {
                        if (string.IsNullOrEmpty(entry.Name)) continue;
                        string key = entry.FullName.Replace('\\', '/').TrimStart('/');
                        using (var es = entry.Open())
                        using (var ms = new MemoryStream())
                        {
                            es.CopyTo(ms);
                            _assets[key] = ms.ToArray();
                        }
                    }
                }
            }
        }

        public bool Start()
        {
            for (int p = 8080; p <= 8090; p++)
            {
                try
                {
                    var listener = new TcpListener(IPAddress.Any, p);
                    listener.Start();
                    _listener = listener;
                    Port = p;
                    _running = true;
                    _acceptThread = new Thread(AcceptLoop) { IsBackground = true };
                    _acceptThread.Start();
                    return true;
                }
                catch
                {
                    // Try next port
                }
            }
            return false;
        }

        public void Stop()
        {
            _running = false;
            try { if (_listener != null) _listener.Stop(); } catch { }
        }

        public int GetActiveRoomCount()
        {
            long nowMs = NowMs();
            lock (_syncLock)
            {
                PruneExpiredRoomsLocked(nowMs);
                return _rooms.Count;
            }
        }

        private void AcceptLoop()
        {
            while (_running)
            {
                try
                {
                    var client = _listener.AcceptTcpClient();
                    ThreadPool.QueueUserWorkItem(delegate { HandleClient(client); });
                }
                catch
                {
                    if (!_running) break;
                }
            }
        }

        private void HandleClient(TcpClient client)
        {
            using (client)
            {
                client.ReceiveTimeout = 10000;
                client.SendTimeout = 10000;
                using (var stream = client.GetStream())
                {
                    try
                    {
                        string method;
                        string rawTarget;
                        Dictionary<string, string> headers;
                        byte[] bodyBytes;
                        if (!ReadHttpRequest(stream, out method, out rawTarget, out headers, out bodyBytes)) return;

                        string path = rawTarget;
                        string query = "";
                        int qIdx = rawTarget.IndexOf('?');
                        if (qIdx >= 0)
                        {
                            path = rawTarget.Substring(0, qIdx);
                            query = rawTarget.Substring(qIdx + 1);
                        }
                        path = Uri.UnescapeDataString(path).TrimStart('/');
                        if (string.IsNullOrEmpty(path)) path = "index.html";

                        if (string.Equals(path, "botc_sync.php", StringComparison.OrdinalIgnoreCase))
                        {
                            string respJson = HandleSync(method, query, headers, bodyBytes);
                            WriteResponse(stream, "200 OK", "application/json; charset=utf-8", Encoding.UTF8.GetBytes(respJson), "no-store, no-cache, must-revalidate, max-age=0");
                            return;
                        }

                        byte[] assetBytes;
                        if (_assets.TryGetValue(path, out assetBytes))
                        {
                            string mime = GetMimeType(path);
                            string cache = (path.EndsWith(".webp", StringComparison.OrdinalIgnoreCase) || path.EndsWith(".png", StringComparison.OrdinalIgnoreCase) || path.StartsWith("vendor/", StringComparison.OrdinalIgnoreCase))
                                ? "public, max-age=3600"
                                : "no-cache";
                            WriteResponse(stream, "200 OK", mime, assetBytes, cache);
                            return;
                        }

                        WriteResponse(stream, "404 Not Found", "text/plain; charset=utf-8", Encoding.UTF8.GetBytes("404 Not Found: " + path), "no-store");
                    }
                    catch
                    {
                        // Ignore malformed or aborted socket connections
                    }
                }
            }
        }

        private static bool ReadHttpRequest(NetworkStream stream, out string method, out string target, out Dictionary<string, string> headers, out byte[] body)
        {
            method = "";
            target = "";
            headers = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            body = new byte[0];

            var buf = new byte[65536];
            int total = 0;
            int headerEnd = -1;
            while (total < buf.Length)
            {
                int n = stream.Read(buf, total, buf.Length - total);
                if (n <= 0) break;
                total += n;
                headerEnd = FindHeaderEnd(buf, total);
                if (headerEnd >= 0) break;
            }
            if (headerEnd < 0) return false;

            string headerText = Encoding.ASCII.GetString(buf, 0, headerEnd);
            string[] lines = headerText.Split(new[] { "\r\n" }, StringSplitOptions.None);
            if (lines.Length == 0) return false;

            string[] reqParts = lines[0].Split(' ');
            if (reqParts.Length < 2) return false;
            method = reqParts[0].ToUpperInvariant();
            target = reqParts[1];

            for (int i = 1; i < lines.Length; i++)
            {
                int colon = lines[i].IndexOf(':');
                if (colon > 0)
                {
                    string k = lines[i].Substring(0, colon).Trim();
                    string v = lines[i].Substring(colon + 1).Trim();
                    headers[k] = v;
                }
            }

            int contentLength = 0;
            string clVal;
            if (headers.TryGetValue("Content-Length", out clVal)) int.TryParse(clVal, out contentLength);
            if (contentLength > 0 && contentLength < 4 * 1024 * 1024)
            {
                body = new byte[contentLength];
                int bodyStart = headerEnd + 4;
                int already = Math.Max(0, total - bodyStart);
                if (already > 0)
                {
                    int copyLen = Math.Min(already, contentLength);
                    Buffer.BlockCopy(buf, bodyStart, body, 0, copyLen);
                }
                int pos = already;
                while (pos < contentLength)
                {
                    int n = stream.Read(body, pos, contentLength - pos);
                    if (n <= 0) break;
                    pos += n;
                }
            }
            return true;
        }

        private static int FindHeaderEnd(byte[] buf, int len)
        {
            for (int i = 0; i <= len - 4; i++)
            {
                if (buf[i] == '\r' && buf[i + 1] == '\n' && buf[i + 2] == '\r' && buf[i + 3] == '\n') return i;
            }
            return -1;
        }

        private static void WriteResponse(NetworkStream stream, string status, string contentType, byte[] body, string cacheControl)
        {
            string hdr =
                "HTTP/1.1 " + status + "\r\n" +
                "Content-Type: " + contentType + "\r\n" +
                "Content-Length: " + body.Length + "\r\n" +
                "Cache-Control: " + cacheControl + "\r\n" +
                "Connection: close\r\n\r\n";
            byte[] hdrBytes = Encoding.ASCII.GetBytes(hdr);
            stream.Write(hdrBytes, 0, hdrBytes.Length);
            if (body.Length > 0) stream.Write(body, 0, body.Length);
        }

        private string HandleSync(string method, string queryStr, Dictionary<string, string> headers, byte[] bodyBytes)
        {
            var js = new JavaScriptSerializer { MaxJsonLength = 8 * 1024 * 1024 };
            var qs = ParseQuery(queryStr);
            long nowMs = NowMs();

            if (qs.ContainsKey("list_active"))
            {
                var list = new List<Dictionary<string, object>>();
                lock (_syncLock)
                {
                    PruneExpiredRoomsLocked(nowMs);
                    foreach (var kv in _rooms)
                    {
                        var r = kv.Value;
                        int pCount = 0;
                        if (r.State != null && r.State.ContainsKey("players"))
                        {
                            var pl = r.State["players"] as System.Collections.ICollection;
                            if (pl != null) pCount = pl.Count;
                        }
                        PruneHeartbeatsLocked(r, nowMs);
                        list.Add(new Dictionary<string, object>
                        {
                            { "room", kv.Key },
                            { "hasPassword", !string.IsNullOrEmpty(r.PasswordHash) },
                            { "players", pCount },
                            { "phones", r.Heartbeats.Count },
                            { "lastSeenAt", r.LastSeenAt }
                        });
                    }
                }
                list.Sort(delegate(Dictionary<string, object> a, Dictionary<string, object> b)
                {
                    long la = Convert.ToInt64(a["lastSeenAt"]);
                    long lb = Convert.ToInt64(b["lastSeenAt"]);
                    return lb.CompareTo(la);
                });
                return js.Serialize(new Dictionary<string, object>
                {
                    { "ok", true },
                    { "rooms", list },
                    { "ttlMs", ActiveTtlMs }
                });
            }

            Dictionary<string, object> input = null;
            if (method == "POST" && bodyBytes != null && bodyBytes.Length > 0)
            {
                try
                {
                    string rawBody = Encoding.UTF8.GetString(bodyBytes);
                    input = js.Deserialize<Dictionary<string, object>>(rawBody);
                }
                catch { input = null; }
            }

            if (qs.ContainsKey("layout"))
            {
                string layoutPage = SanitizeKey(qs["layout"], "display");
                lock (_syncLock)
                {
                    if (method == "POST")
                    {
                        var lay = (input != null && input.ContainsKey("layout")) ? input["layout"] as Dictionary<string, object> : null;
                        if (lay == null) return js.Serialize(new Dictionary<string, object> { { "ok", false }, { "error", "Invalid layout payload" } });
                        _layouts[layoutPage] = new LayoutRecord { Layout = lay, UpdatedAt = nowMs };
                        return js.Serialize(new Dictionary<string, object> { { "ok", true }, { "layout", lay }, { "updatedAt", nowMs } });
                    }
                    LayoutRecord rec;
                    _layouts.TryGetValue(layoutPage, out rec);
                    return js.Serialize(new Dictionary<string, object>
                    {
                        { "ok", true },
                        { "layout", rec != null ? (object)rec.Layout : null },
                        { "updatedAt", rec != null ? rec.UpdatedAt : 0 }
                    });
                }
            }

            string rawRoom = qs.ContainsKey("room") ? qs["room"] : "town-square-1";
            string room = SanitizeKey(rawRoom, "town-square-1");

            lock (_syncLock)
            {
                PruneExpiredRoomsLocked(nowMs);
                RoomRecord data;
                if (!_rooms.TryGetValue(room, out data))
                {
                    data = new RoomRecord();
                    _rooms[room] = data;
                }
                PruneHeartbeatsLocked(data, nowMs);

                bool hasPassword = !string.IsNullOrEmpty(data.PasswordHash);
                string providedAuth = qs.ContainsKey("auth") ? qs["auth"] : "";
                if (string.IsNullOrEmpty(providedAuth) && headers.ContainsKey("X-Room-Auth")) providedAuth = headers["X-Room-Auth"];
                if (string.IsNullOrEmpty(providedAuth) && input != null && input.ContainsKey("auth")) providedAuth = Convert.ToString(input["auth"]);
                bool isAuthorized = !hasPassword || (!string.IsNullOrEmpty(providedAuth) && !string.IsNullOrEmpty(data.AuthToken) && string.Equals(data.AuthToken, providedAuth, StringComparison.Ordinal));

                if (method == "GET" && qs.ContainsKey("active") && isAuthorized)
                {
                    data.LastSeenAt = nowMs;
                }

                if (method == "POST" && input != null)
                {
                    string type = input.ContainsKey("type") ? Convert.ToString(input["type"]) : "";
                    string senderId = input.ContainsKey("senderId") ? Convert.ToString(input["senderId"]) : "";

                    if (type == "verify_room_password")
                    {
                        string pw = input.ContainsKey("password") ? Convert.ToString(input["password"]) : "";
                        if (!hasPassword)
                        {
                            return js.Serialize(new Dictionary<string, object> { { "ok", true }, { "authorized", true }, { "hasPassword", false }, { "authToken", "" } });
                        }
                        if (VerifyPassword(pw, data.PasswordHash))
                        {
                            if (string.IsNullOrEmpty(data.AuthToken)) data.AuthToken = NewToken();
                            data.LastSeenAt = nowMs;
                            return js.Serialize(new Dictionary<string, object> { { "ok", true }, { "authorized", true }, { "hasPassword", true }, { "authToken", data.AuthToken } });
                        }
                        return js.Serialize(new Dictionary<string, object> { { "ok", false }, { "authorized", false }, { "hasPassword", true }, { "error", "Incorrect room password" } });
                    }

                    if (type == "set_room_password")
                    {
                        if (hasPassword && !isAuthorized)
                        {
                            return js.Serialize(new Dictionary<string, object> { { "ok", false }, { "locked", true }, { "hasPassword", true }, { "error", "Current room password required" } });
                        }
                        string pw = input.ContainsKey("password") ? Convert.ToString(input["password"]) : "";
                        if (string.IsNullOrEmpty(pw))
                        {
                            data.PasswordHash = "";
                            data.AuthToken = "";
                            data.LastSeenAt = nowMs;
                            return js.Serialize(new Dictionary<string, object> { { "ok", true }, { "hasPassword", false }, { "authToken", "" } });
                        }
                        data.PasswordHash = HashPassword(pw);
                        data.AuthToken = NewToken();
                        data.LastSeenAt = nowMs;
                        return js.Serialize(new Dictionary<string, object> { { "ok", true }, { "hasPassword", true }, { "authToken", data.AuthToken } });
                    }

                    if (!isAuthorized)
                    {
                        return js.Serialize(new Dictionary<string, object> { { "ok", false }, { "locked", true }, { "hasPassword", true }, { "error", "Room password required" } });
                    }

                    var payload = input.ContainsKey("payload") ? input["payload"] as Dictionary<string, object> : null;
                    if ((type == "display_sync" || type == "grimoire_sync") && payload != null)
                    {
                        if (type == "display_sync" && !payload.ContainsKey("grimoireOwnerToken") && data.State != null && data.State.ContainsKey("grimoireOwnerToken"))
                        {
                            payload["grimoireOwnerToken"] = data.State["grimoireOwnerToken"];
                        }
                        if (type == "display_sync" && !payload.ContainsKey("spyGrimoireSnapshot") && data.State != null && data.State.ContainsKey("spyGrimoireSnapshot"))
                        {
                            payload["spyGrimoireSnapshot"] = data.State["spyGrimoireSnapshot"];
                        }
                        if (payload.ContainsKey("seatsLocked") && !Convert.ToBoolean(payload["seatsLocked"]))
                        {
                            payload["grimoireOwnerToken"] = "";
                        }
                        data.State = payload;
                        if (payload.ContainsKey("grimoireSecret") && payload["grimoireSecret"] is Dictionary<string, object>)
                        {
                            data.GrimoireSecret = (Dictionary<string, object>)payload["grimoireSecret"];
                        }
                        data.Version++;
                        data.UpdatedAt = nowMs;
                        data.LastSeenAt = nowMs;
                        data.SenderId = senderId;
                    }
                    else if (type == "phone_action" && payload != null)
                    {
                        if (data.State == null)
                        {
                            data.State = payload;
                        }
                        else
                        {
                            var su = input.ContainsKey("seatUpdate") ? input["seatUpdate"] as Dictionary<string, object> : null;
                            if (su != null && su.ContainsKey("id") && data.State.ContainsKey("players"))
                            {
                                int targetId = Convert.ToInt32(su["id"]);
                                var playersList = data.State["players"] as System.Collections.IList;
                                if (playersList != null)
                                {
                                    foreach (var item in playersList)
                                    {
                                        var p = item as Dictionary<string, object>;
                                        if (p != null && p.ContainsKey("id") && Convert.ToInt32(p["id"]) == targetId)
                                        {
                                            if (su.ContainsKey("name")) p["name"] = su["name"];
                                            if (su.ContainsKey("alive")) p["alive"] = Convert.ToBoolean(su["alive"]);
                                            if (su.ContainsKey("deathReason")) p["deathReason"] = su["deathReason"];
                                            if (su.ContainsKey("hasGhostVote")) p["hasGhostVote"] = Convert.ToBoolean(su["hasGhostVote"]);
                                            break;
                                        }
                                    }
                                }
                            }
                            if (input.ContainsKey("nominationUpdate") && input["nominationUpdate"] is Dictionary<string, object>)
                            {
                                data.State["nomination"] = input["nominationUpdate"];
                            }
                            else if (input.ContainsKey("voteUpdate") && input["voteUpdate"] is Dictionary<string, object>)
                            {
                                var vu = (Dictionary<string, object>)input["voteUpdate"];
                                int vNomId = vu.ContainsKey("nomineeId") ? Convert.ToInt32(vu["nomineeId"]) : 0;
                                string vSeatId = vu.ContainsKey("seatId") ? Convert.ToString(vu["seatId"]) : "";
                                var nom = data.State.ContainsKey("nomination") ? data.State["nomination"] as Dictionary<string, object> : null;
                                if (nom != null && vNomId > 0 && !string.IsNullOrEmpty(vSeatId) && nom.ContainsKey("nomineeId") && Convert.ToInt32(nom["nomineeId"]) == vNomId)
                                {
                                    var votes = nom.ContainsKey("votes") ? nom["votes"] as Dictionary<string, object> : null;
                                    if (votes == null)
                                    {
                                        votes = new Dictionary<string, object>();
                                        nom["votes"] = votes;
                                    }
                                    bool voted = vu.ContainsKey("voted") && Convert.ToBoolean(vu["voted"]);
                                    if (voted) votes[vSeatId] = true;
                                    else votes.Remove(vSeatId);
                                }
                            }
                            else if (payload.ContainsKey("nomination"))
                            {
                                data.State["nomination"] = payload["nomination"];
                            }
                        }
                        data.Version++;
                        data.UpdatedAt = nowMs;
                        data.LastSeenAt = nowMs;
                        data.SenderId = senderId;
                    }
                    else if (type == "phone_heartbeat" && !string.IsNullOrEmpty(senderId))
                    {
                        data.Heartbeats[senderId] = new Dictionary<string, object>
                        {
                            { "seatId", input.ContainsKey("seatId") ? Convert.ToInt32(input["seatId"]) : 1 },
                            { "playerName", input.ContainsKey("playerName") ? Convert.ToString(input["playerName"]) : "" },
                            { "alive", !input.ContainsKey("alive") || Convert.ToBoolean(input["alive"]) },
                            { "deathReason", input.ContainsKey("deathReason") ? input["deathReason"] : null },
                            { "hasGhostVote", !input.ContainsKey("hasGhostVote") || Convert.ToBoolean(input["hasGhostVote"]) },
                            { "timestamp", nowMs }
                        };
                        data.LastSeenAt = nowMs;
                    }
                }

                if (!isAuthorized)
                {
                    return js.Serialize(new Dictionary<string, object>
                    {
                        { "ok", true }, { "locked", true }, { "hasPassword", true },
                        { "version", 0 }, { "updatedAt", 0 }, { "senderId", "" },
                        { "state", null }, { "grimoireSecret", null }, { "heartbeats", new Dictionary<string, object>() }
                    });
                }

                return js.Serialize(new Dictionary<string, object>
                {
                    { "ok", true },
                    { "locked", false },
                    { "hasPassword", hasPassword },
                    { "version", data.Version },
                    { "updatedAt", data.UpdatedAt },
                    { "senderId", data.SenderId },
                    { "state", data.State },
                    { "grimoireSecret", data.GrimoireSecret },
                    { "heartbeats", data.Heartbeats }
                });
            }
        }

        private void PruneExpiredRoomsLocked(long nowMs)
        {
            var expired = new List<string>();
            foreach (var kv in _rooms)
            {
                if (kv.Value.LastSeenAt > 0 && (nowMs - kv.Value.LastSeenAt) > ActiveTtlMs)
                {
                    expired.Add(kv.Key);
                }
            }
            foreach (string k in expired) _rooms.Remove(k);
        }

        private static void PruneHeartbeatsLocked(RoomRecord data, long nowMs)
        {
            var stale = new List<string>();
            foreach (var kv in data.Heartbeats)
            {
                long ts = kv.Value.ContainsKey("timestamp") ? Convert.ToInt64(kv.Value["timestamp"]) : 0;
                if ((nowMs - ts) > 12000) stale.Add(kv.Key);
            }
            foreach (string k in stale) data.Heartbeats.Remove(k);
        }

        private static Dictionary<string, string> ParseQuery(string queryStr)
        {
            var dict = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            if (string.IsNullOrEmpty(queryStr)) return dict;
            string[] parts = queryStr.Split('&');
            foreach (string part in parts)
            {
                if (string.IsNullOrEmpty(part)) continue;
                int eq = part.IndexOf('=');
                if (eq >= 0) dict[Uri.UnescapeDataString(part.Substring(0, eq))] = Uri.UnescapeDataString(part.Substring(eq + 1));
                else dict[Uri.UnescapeDataString(part)] = "";
            }
            return dict;
        }

        private static string SanitizeKey(string raw, string fallback)
        {
            if (string.IsNullOrWhiteSpace(raw)) return fallback;
            var sb = new StringBuilder();
            foreach (char ch in raw.Trim())
            {
                if ((ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || (ch >= '0' && ch <= '9') || ch == '_' || ch == '-') sb.Append(ch);
                else sb.Append('_');
            }
            string s = sb.ToString();
            return string.IsNullOrEmpty(s) ? fallback : s;
        }

        private static long NowMs()
        {
            return (long)(DateTime.UtcNow - new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc)).TotalMilliseconds;
        }

        private static string NewToken()
        {
            var b = new byte[16];
            using (var rng = new RNGCryptoServiceProvider()) rng.GetBytes(b);
            return BitConverter.ToString(b).Replace("-", "").ToLowerInvariant();
        }

        private static string HashPassword(string pw)
        {
            var salt = new byte[16];
            using (var rng = new RNGCryptoServiceProvider()) rng.GetBytes(salt);
            using (var sha = SHA256.Create())
            {
                byte[] pwBytes = Encoding.UTF8.GetBytes(pw);
                byte[] combined = new byte[salt.Length + pwBytes.Length];
                Buffer.BlockCopy(salt, 0, combined, 0, salt.Length);
                Buffer.BlockCopy(pwBytes, 0, combined, salt.Length, pwBytes.Length);
                byte[] hash = sha.ComputeHash(combined);
                return Convert.ToBase64String(salt) + ":" + Convert.ToBase64String(hash);
            }
        }

        private static bool VerifyPassword(string pw, string stored)
        {
            if (string.IsNullOrEmpty(stored)) return false;
            string[] parts = stored.Split(':');
            if (parts.Length != 2) return false;
            byte[] salt = Convert.FromBase64String(parts[0]);
            using (var sha = SHA256.Create())
            {
                byte[] pwBytes = Encoding.UTF8.GetBytes(pw);
                byte[] combined = new byte[salt.Length + pwBytes.Length];
                Buffer.BlockCopy(salt, 0, combined, 0, salt.Length);
                Buffer.BlockCopy(pwBytes, 0, combined, salt.Length, pwBytes.Length);
                string candidate = Convert.ToBase64String(sha.ComputeHash(combined));
                return string.Equals(candidate, parts[1], StringComparison.Ordinal);
            }
        }

        private static string GetMimeType(string path)
        {
            string ext = Path.GetExtension(path).ToLowerInvariant();
            if (ext == ".html" || ext == ".htm") return "text/html; charset=utf-8";
            if (ext == ".js") return "application/javascript; charset=utf-8";
            if (ext == ".css") return "text/css; charset=utf-8";
            if (ext == ".json") return "application/json; charset=utf-8";
            if (ext == ".webp") return "image/webp";
            if (ext == ".png") return "image/png";
            if (ext == ".jpg" || ext == ".jpeg") return "image/jpeg";
            if (ext == ".svg") return "image/svg+xml";
            if (ext == ".pdf") return "application/pdf";
            return "application/octet-stream";
        }

        public static string GetLocalLanIp()
        {
            try
            {
                foreach (NetworkInterface ni in NetworkInterface.GetAllNetworkInterfaces())
                {
                    if (ni.OperationalStatus != OperationalStatus.Up) continue;
                    if (ni.NetworkInterfaceType == NetworkInterfaceType.Loopback) continue;
                    foreach (UnicastIPAddressInformation ip in ni.GetIPProperties().UnicastAddresses)
                    {
                        if (ip.Address.AddressFamily == AddressFamily.InterNetwork && !IPAddress.IsLoopback(ip.Address))
                        {
                            string s = ip.Address.ToString();
                            if (!s.StartsWith("169.254.")) return s;
                        }
                    }
                }
            }
            catch { }
            return "127.0.0.1";
        }
    }
}
