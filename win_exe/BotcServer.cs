using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.IO.Compression;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Reflection;
using System.Runtime.InteropServices;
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

    internal static class UiDraw
    {
        public static GraphicsPath RoundedRect(Rectangle bounds, int radius)
        {
            int d = radius * 2;
            var path = new GraphicsPath();
            if (radius <= 0) { path.AddRectangle(bounds); return path; }
            path.AddArc(bounds.X, bounds.Y, d, d, 180, 90);
            path.AddArc(bounds.Right - d, bounds.Y, d, d, 270, 90);
            path.AddArc(bounds.Right - d, bounds.Bottom - d, d, d, 0, 90);
            path.AddArc(bounds.X, bounds.Bottom - d, d, d, 90, 90);
            path.CloseFigure();
            return path;
        }
    }

    internal sealed class RoundedCard : Panel
    {
        public int CornerRadius = 14;
        public Color FillColor = Color.FromArgb(28, 25, 23);
        public Color BorderColor = Color.FromArgb(56, 51, 48);

        public RoundedCard()
        {
            DoubleBuffered = true;
            BackColor = Color.Transparent;
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
            var rect = new Rectangle(0, 0, Width - 1, Height - 1);
            using (var path = UiDraw.RoundedRect(rect, CornerRadius))
            using (var brush = new SolidBrush(FillColor))
            using (var pen = new Pen(BorderColor, 1.2f))
            {
                e.Graphics.FillPath(brush, path);
                e.Graphics.DrawPath(pen, path);
            }
            base.OnPaint(e);
        }
    }

    internal sealed class RoundedPillButton : Button
    {
        public int CornerRadius = 12;
        public Color PillBackColor = Color.FromArgb(159, 18, 57);
        public Color PillHoverColor = Color.FromArgb(190, 18, 60);
        public Color PillBorderColor = Color.FromArgb(225, 29, 72);
        private bool _hover;

        public RoundedPillButton()
        {
            FlatStyle = FlatStyle.Flat;
            FlatAppearance.BorderSize = 0;
            BackColor = Color.Transparent;
            ForeColor = Color.White;
            Cursor = Cursors.Hand;
            SetStyle(ControlStyles.UserPaint | ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer, true);
        }

        protected override void OnMouseEnter(EventArgs e) { _hover = true; Invalidate(); base.OnMouseEnter(e); }
        protected override void OnMouseLeave(EventArgs e) { _hover = false; Invalidate(); base.OnMouseLeave(e); }

        protected override void OnPaint(PaintEventArgs e)
        {
            e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
            var parentBg = Parent != null ? Parent.BackColor : Color.FromArgb(18, 16, 15);
            if (parentBg == Color.Transparent && Parent is RoundedCard) parentBg = ((RoundedCard)Parent).FillColor;
            using (var bgBrush = new SolidBrush(parentBg))
            {
                e.Graphics.FillRectangle(bgBrush, ClientRectangle);
            }
            var rect = new Rectangle(1, 1, Width - 3, Height - 3);
            using (var path = UiDraw.RoundedRect(rect, CornerRadius))
            using (var fill = new SolidBrush(_hover ? PillHoverColor : PillBackColor))
            using (var pen = new Pen(PillBorderColor, 1.2f))
            {
                e.Graphics.FillPath(fill, path);
                e.Graphics.DrawPath(pen, path);
            }
            TextRenderer.DrawText(
                e.Graphics,
                Text,
                Font,
                ClientRectangle,
                ForeColor,
                TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.EndEllipsis
            );
        }
    }

    internal sealed class ThemeToggleControl : Control
    {
        private bool _isParchment;
        public event EventHandler Toggled;

        public bool IsParchment
        {
            get { return _isParchment; }
            set { _isParchment = value; Invalidate(); }
        }

        public ThemeToggleControl()
        {
            Size = new Size(216, 30);
            Cursor = Cursors.Hand;
            DoubleBuffered = true;
            BackColor = Color.FromArgb(28, 25, 23);
        }

        protected override void OnClick(EventArgs e)
        {
            _isParchment = !_isParchment;
            Invalidate();
            if (Toggled != null) Toggled(this, EventArgs.Empty);
            base.OnClick(e);
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
            var labelRect = new Rectangle(0, 0, Width - 52, Height);
            string label = _isParchment ? "Default Theme: Parchment" : "Default Theme: Dark";
            TextRenderer.DrawText(e.Graphics, label, Font, labelRect, Color.FromArgb(231, 229, 228), TextFormatFlags.Left | TextFormatFlags.VerticalCenter);

            var trackRect = new Rectangle(Width - 46, 4, 44, 22);
            Color trackColor = _isParchment ? Color.FromArgb(217, 119, 6) : Color.FromArgb(68, 64, 60);
            using (var trackPath = UiDraw.RoundedRect(trackRect, 11))
            using (var trackBrush = new SolidBrush(trackColor))
            {
                e.Graphics.FillPath(trackBrush, trackPath);
            }

            int knobX = _isParchment ? trackRect.Right - 19 : trackRect.Left + 3;
            var knobRect = new Rectangle(knobX, trackRect.Top + 3, 16, 16);
            using (var knobBrush = new SolidBrush(Color.FromArgb(250, 245, 235)))
            {
                e.Graphics.FillEllipse(knobBrush, knobRect);
            }
        }
    }

    internal sealed class ServerWindow : Form
    {
        [DllImport("user32.dll", CharSet = CharSet.Auto)]
        private static extern IntPtr SendMessage(IntPtr hWnd, int msg, IntPtr wParam, IntPtr lParam);
        private const int WM_SETICON = 0x0080;

        private readonly BotcHttpServer _server;
        private readonly Label _roomsLabel;
        private readonly System.Windows.Forms.Timer _uiTimer;
        private readonly NotifyIcon _trayIcon;
        private readonly ThemeToggleControl _themeToggle;
        private readonly string _localUrl;
        private readonly string _lanUrl;
        private readonly string _themePrefPath;
        private bool _trayTipShown;

        public ServerWindow(BotcHttpServer server)
        {
            _server = server;
            _themePrefPath = Path.Combine(Path.GetTempPath(), "botc_exe_theme.txt");

            Text = "Blood on the Clocktower - Standalone Server";
            FormBorderStyle = FormBorderStyle.FixedSingle;
            MaximizeBox = false;
            StartPosition = FormStartPosition.CenterScreen;
            ClientSize = new Size(570, 445);
            BackColor = Color.FromArgb(18, 16, 15);
            ForeColor = Color.FromArgb(231, 229, 228);
            Font = new Font("Segoe UI", 9.5f);

            Icon appIcon = null;
            try { appIcon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch { }
            if (appIcon != null)
            {
                Icon = appIcon;
                HandleCreated += delegate
                {
                    try
                    {
                        SendMessage(Handle, WM_SETICON, (IntPtr)0, appIcon.Handle);
                        SendMessage(Handle, WM_SETICON, (IntPtr)1, appIcon.Handle);
                    }
                    catch { }
                };
            }

            _localUrl = "http://localhost:" + _server.Port + "/";
            string lanIp = BotcHttpServer.GetLocalLanIp();
            _lanUrl = "http://" + (string.IsNullOrEmpty(lanIp) ? "localhost" : lanIp) + ":" + _server.Port + "/";

            var trayMenu = new ContextMenuStrip();
            trayMenu.Items.Add("Open Town Square Portal", null, delegate { LaunchAppWindow(GetPortalUrl()); });
            trayMenu.Items.Add("Copy Wi-Fi URL", null, delegate { try { Clipboard.SetText(_lanUrl); } catch { } });
            trayMenu.Items.Add("Restore Status Window", null, delegate { RestoreFromTray(); });
            trayMenu.Items.Add(new ToolStripSeparator());
            trayMenu.Items.Add("Stop/Exit Server", null, delegate { Close(); });

            _trayIcon = new NotifyIcon
            {
                Icon = appIcon ?? SystemIcons.Application,
                Text = "BOTC Server Running (Port " + _server.Port + ")",
                ContextMenuStrip = trayMenu,
                Visible = true
            };
            _trayIcon.DoubleClick += delegate { RestoreFromTray(); };

            // Header
            var headerBadge = new PictureBox
            {
                Size = new Size(38, 38),
                Location = new Point(22, 18),
                SizeMode = PictureBoxSizeMode.Zoom,
                Image = appIcon != null ? appIcon.ToBitmap() : null
            };
            Controls.Add(headerBadge);

            var title = new Label
            {
                Text = "BLOOD ON THE CLOCKTOWER",
                Font = new Font("Georgia", 13.5f, FontStyle.Bold),
                ForeColor = Color.FromArgb(253, 230, 138),
                Location = new Point(68, 16),
                AutoSize = true
            };
            Controls.Add(title);

            var sub = new Label
            {
                Text = "Standalone Local Server  •  Minimize to send to System Tray",
                Font = new Font("Segoe UI", 9f),
                ForeColor = Color.FromArgb(168, 162, 158),
                Location = new Point(70, 41),
                AutoSize = true
            };
            Controls.Add(sub);

            // Card 1: Server Status & Addresses
            var statusCard = new RoundedCard
            {
                Location = new Point(22, 74),
                Size = new Size(526, 136),
                FillColor = Color.FromArgb(28, 25, 23),
                BorderColor = Color.FromArgb(76, 29, 36)
            };
            Controls.Add(statusCard);

            statusCard.Controls.Add(new Label
            {
                Text = "SERVER STATUS & ADDRESSES",
                UseMnemonic = false,
                Font = new Font("Segoe UI", 8f, FontStyle.Bold),
                ForeColor = Color.FromArgb(251, 191, 36),
                Location = new Point(16, 12),
                AutoSize = true,
                BackColor = Color.FromArgb(28, 25, 23)
            });

            statusCard.Controls.Add(new Label
            {
                Text = "This PC:  " + _localUrl,
                ForeColor = Color.FromArgb(214, 211, 209),
                Location = new Point(16, 36),
                AutoSize = true,
                BackColor = Color.FromArgb(28, 25, 23)
            });

            var lanPill = new RoundedCard
            {
                Location = new Point(16, 62),
                Size = new Size(396, 34),
                CornerRadius = 10,
                FillColor = Color.FromArgb(16, 42, 34),
                BorderColor = Color.FromArgb(4, 120, 87)
            };
            lanPill.Controls.Add(new Label
            {
                Text = "Wi-Fi / Phones:  " + _lanUrl,
                Font = new Font("Segoe UI", 9.5f, FontStyle.Bold),
                ForeColor = Color.FromArgb(110, 231, 183),
                Location = new Point(12, 7),
                AutoSize = true,
                BackColor = Color.FromArgb(16, 42, 34)
            });
            statusCard.Controls.Add(lanPill);

            var copyBtn = new RoundedPillButton
            {
                Text = "Copy",
                Location = new Point(422, 62),
                Size = new Size(88, 34),
                CornerRadius = 10,
                Font = new Font("Segoe UI", 9f, FontStyle.Bold),
                PillBackColor = Color.FromArgb(48, 43, 40),
                PillHoverColor = Color.FromArgb(68, 62, 58),
                PillBorderColor = Color.FromArgb(95, 88, 82)
            };
            copyBtn.Click += delegate
            {
                try
                {
                    Clipboard.SetText(_lanUrl);
                    copyBtn.Text = "Copied!";
                    var resetTimer = new System.Windows.Forms.Timer { Interval = 1400 };
                    resetTimer.Tick += delegate
                    {
                        resetTimer.Stop();
                        resetTimer.Dispose();
                        copyBtn.Text = "Copy";
                    };
                    resetTimer.Start();
                }
                catch { }
            };
            statusCard.Controls.Add(copyBtn);

            _roomsLabel = new Label
            {
                Text = "● Server Running   |   Active Rooms: 0   |   Assets Indexed: " + _server.AssetCount,
                Font = new Font("Segoe UI", 8.5f),
                ForeColor = Color.FromArgb(168, 162, 158),
                Location = new Point(16, 106),
                AutoSize = true,
                BackColor = Color.FromArgb(28, 25, 23)
            };
            statusCard.Controls.Add(_roomsLabel);

            // Middle Row: Left = Quick Options, Right = How to Host (3 Steps)
            var optionsCard = new RoundedCard
            {
                Location = new Point(22, 224),
                Size = new Size(254, 144),
                FillColor = Color.FromArgb(28, 25, 23),
                BorderColor = Color.FromArgb(56, 51, 48)
            };
            Controls.Add(optionsCard);

            optionsCard.Controls.Add(new Label
            {
                Text = "QUICK OPTIONS",
                Font = new Font("Segoe UI", 8f, FontStyle.Bold),
                ForeColor = Color.FromArgb(251, 191, 36),
                Location = new Point(16, 12),
                AutoSize = true,
                BackColor = Color.FromArgb(28, 25, 23)
            });

            bool savedParchment = false;
            try
            {
                if (File.Exists(_themePrefPath))
                {
                    savedParchment = File.ReadAllText(_themePrefPath).Trim().Equals("parchment", StringComparison.OrdinalIgnoreCase);
                }
            }
            catch { }

            _themeToggle = new ThemeToggleControl
            {
                Location = new Point(16, 42),
                Font = new Font("Segoe UI", 9f, FontStyle.Bold),
                IsParchment = savedParchment
            };
            _themeToggle.Toggled += delegate
            {
                try { File.WriteAllText(_themePrefPath, _themeToggle.IsParchment ? "parchment" : "dark"); } catch { }
            };
            optionsCard.Controls.Add(_themeToggle);

            optionsCard.Controls.Add(new Label
            {
                Text = "Choose the theme applied when\nlaunching the Town Square Portal.",
                Font = new Font("Segoe UI", 8.5f),
                ForeColor = Color.FromArgb(168, 162, 158),
                Location = new Point(16, 84),
                Size = new Size(222, 42),
                BackColor = Color.FromArgb(28, 25, 23)
            });

            var guideCard = new RoundedCard
            {
                Location = new Point(290, 224),
                Size = new Size(258, 144),
                FillColor = Color.FromArgb(28, 25, 23),
                BorderColor = Color.FromArgb(56, 51, 48)
            };
            Controls.Add(guideCard);

            guideCard.Controls.Add(new Label
            {
                Text = "HOW TO HOST (3 STEPS)",
                Font = new Font("Segoe UI", 8f, FontStyle.Bold),
                ForeColor = Color.FromArgb(147, 197, 253),
                Location = new Point(16, 12),
                AutoSize = true,
                BackColor = Color.FromArgb(28, 25, 23)
            });

            guideCard.Controls.Add(new Label
            {
                Text = "1. Connect PC & phones to same Wi-Fi\n2. Click Open Town Square Portal below\n3. Share the Wi-Fi URL or QR code",
                UseMnemonic = false,
                Font = new Font("Segoe UI", 8.75f),
                ForeColor = Color.FromArgb(214, 211, 209),
                Location = new Point(16, 38),
                Size = new Size(228, 86),
                BackColor = Color.FromArgb(28, 25, 23)
            });

            // Bottom Action Bar
            var openBtn = new RoundedPillButton
            {
                Text = "Open Town Square Portal →",
                Location = new Point(22, 384),
                Size = new Size(340, 42),
                CornerRadius = 12,
                Font = new Font("Segoe UI", 10f, FontStyle.Bold),
                PillBackColor = Color.FromArgb(159, 18, 57),
                PillHoverColor = Color.FromArgb(190, 18, 60),
                PillBorderColor = Color.FromArgb(225, 29, 72)
            };
            openBtn.Click += delegate { LaunchAppWindow(GetPortalUrl()); };
            Controls.Add(openBtn);

            var stopBtn = new RoundedPillButton
            {
                Text = "Stop/Exit Server",
                Location = new Point(376, 384),
                Size = new Size(172, 42),
                CornerRadius = 12,
                Font = new Font("Segoe UI", 9.5f, FontStyle.Bold),
                PillBackColor = Color.FromArgb(52, 47, 45),
                PillHoverColor = Color.FromArgb(74, 67, 64),
                PillBorderColor = Color.FromArgb(95, 88, 82)
            };
            stopBtn.Click += delegate { Close(); };
            Controls.Add(stopBtn);

            _uiTimer = new System.Windows.Forms.Timer { Interval = 2000 };
            _uiTimer.Tick += delegate
            {
                _roomsLabel.Text = "● Server Running   |   Active Rooms: " + _server.GetActiveRoomCount() + "   |   Assets Indexed: " + _server.AssetCount;
            };
            _uiTimer.Start();

            Resize += delegate
            {
                if (WindowState == FormWindowState.Minimized)
                {
                    _uiTimer.Stop();
                    ShowInTaskbar = false;
                    Hide();
                    if (!_trayTipShown)
                    {
                        _trayTipShown = true;
                        _trayIcon.ShowBalloonTip(2500, "BOTC Server", "Running in the system tray. Double-click to restore.", ToolTipIcon.Info);
                    }
                }
            };
        }

        private string GetPortalUrl()
        {
            string mode = (_themeToggle != null && _themeToggle.IsParchment) ? "parchment" : "dark";
            return _localUrl + "index.html?theme=" + mode;
        }

        private void RestoreFromTray()
        {
            Show();
            ShowInTaskbar = true;
            WindowState = FormWindowState.Normal;
            if (_uiTimer != null) _uiTimer.Start();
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
        private readonly Dictionary<string, string> _zipEntries = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        private readonly Dictionary<string, byte[]> _hotCache = new Dictionary<string, byte[]>(StringComparer.OrdinalIgnoreCase);
        private readonly Dictionary<string, RoomRecord> _rooms = new Dictionary<string, RoomRecord>(StringComparer.OrdinalIgnoreCase);
        private readonly Dictionary<string, LayoutRecord> _layouts = new Dictionary<string, LayoutRecord>(StringComparer.OrdinalIgnoreCase);
        private readonly object _syncLock = new object();
        private readonly object _zipLock = new object();
        private TcpListener _listener;
        private Thread _acceptThread;
        private volatile bool _running;

        public int Port { get; private set; }
        public int AssetCount { get { return _zipEntries.Count; } }

        public BotcHttpServer()
        {
            IndexEmbeddedZip();
        }

        private void IndexEmbeddedZip()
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
                        _zipEntries[key] = entry.FullName;
                    }
                }
            }
        }

        private bool TryGetAsset(string path, out byte[] data)
        {
            lock (_zipLock)
            {
                if (_hotCache.TryGetValue(path, out data)) return true;
                string entryName;
                if (!_zipEntries.TryGetValue(path, out entryName))
                {
                    data = null;
                    return false;
                }
                var asm = Assembly.GetExecutingAssembly();
                using (var stream = asm.GetManifestResourceStream("BOTC-App.zip"))
                {
                    if (stream == null) { data = null; return false; }
                    using (var archive = new ZipArchive(stream, ZipArchiveMode.Read))
                    {
                        var entry = archive.GetEntry(entryName);
                        if (entry == null) { data = null; return false; }
                        int cap = entry.Length > 0 && entry.Length < int.MaxValue ? (int)entry.Length : 4096;
                        using (var es = entry.Open())
                        using (var ms = new MemoryStream(cap))
                        {
                            es.CopyTo(ms);
                            data = ms.ToArray();
                        }
                    }
                }
                if (data.Length <= 262144 && (path.EndsWith(".html", StringComparison.OrdinalIgnoreCase) || path.EndsWith(".js", StringComparison.OrdinalIgnoreCase) || path.EndsWith(".css", StringComparison.OrdinalIgnoreCase)))
                {
                    _hotCache[path] = data;
                }
                return true;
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
                        if (TryGetAsset(path, out assetBytes))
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
