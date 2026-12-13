// «ولور» on Windows: one window on the live Vellor site (https://leon-gold.github.io/vellor/), so the app is always the
// site's newest version. The window starts on a small local page (src/index.html) that opens the site, or shows an
// offline page. Sign-in and the shop's data stay in this app's own web storage (its WebView profile), printing is the
// site's own window.print() → the Windows printer dialog. Links that leave the site open in the normal browser.
//
// «به‌روزرسانی»: the shell itself updates from GitHub Releases of LEON-Gold/vellor (latest.json, signed with the key in
// the owner's Keychain «vellor-updater-key»). Checked 5 s after start and every 6 hours, and from the menu
// «بررسی به‌روزرسانی». A new version opens the local update window: «نسخه‌ی تازه آمد — نصب کن», download with %,
// signature check, install, restart. Only that local window may call the app (capabilities/update.json).
use std::sync::Mutex;
use std::time::Duration;

use serde_json::{json, Value};
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::{AppHandle, Emitter, Manager, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_updater::{Update, UpdaterExt};

const SITE_HOST: &str = "leon-gold.github.io";
const SITE_PATH: &str = "/vellor";
const EVERY: Duration = Duration::from_secs(6 * 60 * 60);

#[derive(Default)]
struct Pending(Mutex<Option<Update>>);
#[derive(Default)]
struct Ui(Mutex<Value>);

// pages that stay inside the window: the app's own local pages and the Vellor site; everything else → the browser
fn inside(u: &url::Url) -> bool {
    match u.scheme() {
        "tauri" | "about" | "blob" | "data" => true,
        "http" | "https" => {
            let h = u.host_str().unwrap_or("");
            h == "tauri.localhost" || h == "localhost" || (h == SITE_HOST && u.path().starts_with(SITE_PATH))
        }
        _ => false,
    }
}

// the update window: one, small, local; it reads the state with update_state and follows «progress» events
fn show(app: &AppHandle, state: Value) {
    *app.state::<Ui>().0.lock().unwrap() = state.clone();
    if let Some(w) = app.get_webview_window("update") {
        let _ = w.emit("state", state);
        let _ = w.show();
        let _ = w.set_focus();
        return;
    }
    let r = WebviewWindowBuilder::new(app, "update", WebviewUrl::App("update.html".into()))
        .title("به‌روزرسانی ولور")
        .inner_size(440.0, 330.0)
        .resizable(false)
        .minimizable(false)
        .center()
        .build();
    if let Err(e) = r {
        eprintln!("update window: {e}");
    }
}

fn updater(app: &AppHandle) -> tauri_plugin_updater::Result<tauri_plugin_updater::Updater> {
    let mut b = app.updater_builder();
    // tests only: another latest.json (the signature check stays the same, so a wrong file can never install)
    if let Ok(u) = std::env::var("VELLOR_UPDATE_ENDPOINT") {
        if let Ok(url) = url::Url::parse(&u) {
            b = b.endpoints(vec![url])?;
        }
    }
    b.build()
}

// manual = from the menu: also says «به‌روز است» or what went wrong; the automatic checks stay silent then
async fn check(app: AppHandle, manual: bool) {
    let now = app.package_info().version.to_string();
    let res = match updater(&app) {
        Ok(u) => u.check().await,
        Err(e) => Err(e),
    };
    eprintln!("update check (manual={manual}): {}", match &res { Ok(Some(u)) => format!("found {}", u.version), Ok(None) => "none".into(), Err(e) => format!("error {e}") });
    match res {
        Ok(Some(up)) => {
            let st = json!({ "s": "found", "v": up.version, "now": now, "notes": up.body.clone().unwrap_or_default() });
            *app.state::<Pending>().0.lock().unwrap() = Some(up);
            show(&app, st);
            // automated test on Windows (desktop-test.yml): «install:20» waits 20 s (screenshot of the prompt), then installs
            // the way the button does. A signed update only: the signature is checked all the same
            if let Some(secs) = std::env::var("VELLOR_UPDATE_TEST").ok().and_then(|v| v.strip_prefix("install:").and_then(|n| n.parse::<u64>().ok())) {
                tokio::time::sleep(Duration::from_secs(secs)).await;
                let _ = install(app.clone()).await;
            }
        }
        Ok(None) => {
            if manual {
                show(&app, json!({ "s": "none", "now": now }));
            }
        }
        Err(e) => {
            if manual {
                show(&app, json!({ "s": "error", "now": now, "err": e.to_string() }));
            }
        }
    }
}

#[tauri::command]
fn update_state(app: AppHandle) -> Value {
    app.state::<Ui>().0.lock().unwrap().clone()
}

// download (with %), check the signature against the key built into the app, install, start again
#[tauri::command]
async fn install(app: AppHandle) -> Result<(), String> {
    let up = app.state::<Pending>().0.lock().unwrap().take().ok_or("هیچ نسخه‌ی تازه‌ای در صف نیست")?;
    let a = app.clone();
    let mut got: usize = 0;
    let res = up
        .download_and_install(
            move |n, total| {
                got += n;
                let _ = a.emit_to("update", "progress", json!({ "got": got, "total": total }));
            },
            || {},
        )
        .await;
    match res {
        Ok(()) => {
            let _ = app.emit_to("update", "progress", json!({ "done": true }));
            tokio::time::sleep(Duration::from_millis(600)).await;
            app.restart();
        }
        Err(e) => {
            let st = json!({ "s": "error", "now": app.package_info().version.to_string(), "err": e.to_string() });
            *app.state::<Ui>().0.lock().unwrap() = st.clone();
            let _ = app.emit_to("update", "state", st);
            Err(e.to_string())
        }
    }
}

#[tauri::command]
fn check_now(app: AppHandle) {
    tauri::async_runtime::spawn(check(app, true));
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_opener::init())
        .manage(Pending::default())
        .manage(Ui::default())
        .invoke_handler(tauri::generate_handler![update_state, install, check_now])
        .setup(|app| {
            let h = app.handle().clone();
            // the menu: «ولور» → بررسی به‌روزرسانی، بارگذاری دوباره، خروج
            let check_i = MenuItem::with_id(app, "check", "بررسی به‌روزرسانی", true, None::<&str>)?;
            let reload_i = MenuItem::with_id(app, "reload", "بارگذاری دوباره", true, Some("CmdOrCtrl+R"))?;
            let ver = format!("نسخه‌ی {}", app.package_info().version);
            let ver_i = MenuItem::with_id(app, "ver", ver, false, None::<&str>)?;
            let sep = PredefinedMenuItem::separator(app)?;
            let quit_i = PredefinedMenuItem::quit(app, Some("خروج"))?;
            let menu = Menu::with_items(app, &[&Submenu::with_items(app, "ولور", true, &[&check_i, &reload_i, &sep, &ver_i, &quit_i])?])?;
            app.set_menu(menu)?;
            app.on_menu_event(|app, e| match e.id().as_ref() {
                "check" => {
                    tauri::async_runtime::spawn(check(app.clone(), true));
                }
                "reload" => {
                    if let Some(w) = app.get_webview_window("main") {
                        let _ = w.eval("location.reload()");
                    }
                }
                _ => {}
            });

            // the main window on the site; anything outside it opens in the browser
            let opener = h.clone();
            WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .title("ولور")
                .inner_size(1280.0, 820.0)
                .min_inner_size(900.0, 600.0)
                .center()
                .on_navigation(move |u| {
                    if inside(u) {
                        return true;
                    }
                    use tauri_plugin_opener::OpenerExt;
                    let _ = opener.opener().open_url(u.as_str(), None::<&str>);
                    false
                })
                .build()?;

            // automated test only: open the site's print dialog after N seconds (VELLOR_TEST_PRINT=N)
            if let Some(secs) = std::env::var("VELLOR_TEST_PRINT").ok().and_then(|n| n.parse::<u64>().ok()) {
                let p = h.clone();
                tauri::async_runtime::spawn(async move {
                    tokio::time::sleep(Duration::from_secs(secs)).await;
                    if let Some(w) = p.get_webview_window("main") { let _ = w.eval("window.print()"); }
                });
            }
            // updates: 5 s after start, then every 6 hours (VELLOR_UPDATE_DELAY: another first wait, for tests)
            tauri::async_runtime::spawn(async move {
                let first = std::env::var("VELLOR_UPDATE_DELAY").ok().and_then(|n| n.parse::<u64>().ok()).unwrap_or(5);
                tokio::time::sleep(Duration::from_secs(first)).await;
                loop {
                    check(h.clone(), false).await;
                    tokio::time::sleep(EVERY).await;
                }
            });
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("ولور باز نشد");
}
