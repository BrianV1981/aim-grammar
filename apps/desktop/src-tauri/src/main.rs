#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::sync::Mutex;
use std::time::Duration;

use aim_grammar_hud_core::{ClipboardSession, HudCapturePayload, DEFAULT_HOTKEY};
use serde::Serialize;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, State, WindowEvent};
use tauri_plugin_clipboard_manager::ClipboardExt;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

struct HudState {
    clipboard_session: Mutex<ClipboardSession>,
}

#[derive(Debug, Serialize)]
struct HudMeta {
    version: String,
    hotkey: String,
    platform: String,
    wan_egress_bytes: u64,
}

#[derive(Debug, Serialize)]
struct ApplyResult {
    applied: bool,
    restored_prior_clipboard: bool,
}

fn capture_and_show_hud(app: &AppHandle) -> Result<HudCapturePayload, String> {
    let current_clip = app.clipboard().read_text().ok();
    let payload = {
        let state = app.state::<HudState>();
        let mut session = state
            .clipboard_session
            .lock()
            .map_err(|_| "clipboard session mutex poisoned".to_string())?;
        session.begin_capture(current_clip)
    };

    if let Some(win) = app.get_webview_window("hud") {
        let _ = win.show();
        let _ = win.unminimize();
        let _ = win.set_focus();
        let _ = win.emit("hud-captured", &payload);
    }

    Ok(payload)
}

#[tauri::command]
fn capture_clipboard(app: AppHandle) -> Result<HudCapturePayload, String> {
    capture_and_show_hud(&app)
}

#[tauri::command]
fn apply_and_restore_clipboard(
    app: AppHandle,
    state: State<'_, HudState>,
    fixed_text: String,
    restore_prior: bool,
) -> Result<ApplyResult, String> {
    let plan = {
        let mut session = state
            .clipboard_session
            .lock()
            .map_err(|_| "clipboard session mutex poisoned".to_string())?;
        session.plan_apply(fixed_text, restore_prior)
    };

    if let Some(text) = plan.write_now {
        app.clipboard()
            .write_text(text)
            .map_err(|e| format!("failed to write fixed text to clipboard: {e}"))?;
    }

    if plan.hide_hud {
        if let Some(win) = app.get_webview_window("hud") {
            let _ = win.hide();
        }
    }

    let restored = plan.restore_after.is_some();
    if let Some(prior) = plan.restore_after {
        let app_clone = app.clone();
        let delay = plan.restore_delay_ms;
        std::thread::spawn(move || {
            if delay > 0 {
                std::thread::sleep(Duration::from_millis(delay));
            }
            let _ = app_clone.clipboard().write_text(prior);
        });
    }

    Ok(ApplyResult {
        applied: true,
        restored_prior_clipboard: restored,
    })
}

#[tauri::command]
fn dismiss_hud(app: AppHandle, state: State<'_, HudState>) -> Result<bool, String> {
    let plan = {
        let mut session = state
            .clipboard_session
            .lock()
            .map_err(|_| "clipboard session mutex poisoned".to_string())?;
        session.plan_cancel()
    };

    if let Some(prior) = plan.write_now {
        let _ = app.clipboard().write_text(prior);
    }

    if plan.hide_hud {
        if let Some(win) = app.get_webview_window("hud") {
            let _ = win.hide();
        }
    }

    Ok(true)
}

#[tauri::command]
fn get_hud_meta() -> HudMeta {
    HudMeta {
        version: env!("CARGO_PKG_VERSION").to_string(),
        hotkey: DEFAULT_HOTKEY.to_string(),
        platform: std::env::consts::OS.to_string(),
        wan_egress_bytes: 0,
    }
}

fn toggle_hud_window(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("hud") {
        if win.is_visible().unwrap_or(false) {
            let _ = win.hide();
        } else {
            let _ = capture_and_show_hud(app);
        }
    }
}

fn main() {
    tauri::Builder::default()
        .manage(HudState {
            clipboard_session: Mutex::new(ClipboardSession::new()),
        })
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, _shortcut, event| {
                    if event.state() == ShortcutState::Pressed {
                        toggle_hud_window(app);
                    }
                })
                .build(),
        )
        .invoke_handler(tauri::generate_handler![
            capture_clipboard,
            apply_and_restore_clipboard,
            dismiss_hud,
            get_hud_meta
        ])
        .setup(|app| {
            // Register system-wide Alt+Shift+G hotkey to capture clipboard & summon HUD
            let _ = app.global_shortcut().register(DEFAULT_HOTKEY);

            // Build native system tray icon + menu
            let open_item = MenuItem::with_id(
                app,
                "open_hud",
                "Open AIM Grammar HUD (Alt+Shift+G)",
                true,
                None::<&str>,
            )?;
            let capture_item = MenuItem::with_id(
                app,
                "capture_clipboard",
                "Capture & Check Clipboard",
                true,
                None::<&str>,
            )?;
            let quit_item = MenuItem::with_id(app, "quit", "Quit AIM Grammar", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open_item, &capture_item, &quit_item])?;

            let mut tray_builder = TrayIconBuilder::with_id("aim-grammar-tray")
                .menu(&menu)
                .tooltip("AIM Grammar HUD (Alt+Shift+G · 0 B WAN)")
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "open_hud" | "capture_clipboard" => {
                        let _ = capture_and_show_hud(app);
                    }
                    "quit" => {
                        app.exit(0);
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        toggle_hud_window(tray.app_handle());
                    }
                });

            if let Some(icon) = app.default_window_icon() {
                tray_builder = tray_builder.icon(icon.clone());
            }

            let _tray = tray_builder.build(app)?;

            // Hide to tray when window close is requested instead of terminating the tray process
            if let Some(win) = app.get_webview_window("hud") {
                let win_clone = win.clone();
                win.on_window_event(move |event| {
                    if let WindowEvent::CloseRequested { api, .. } = event {
                        api.prevent_close();
                        let _ = win_clone.hide();
                    }
                });
            }

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("failed to run AIM Grammar Desktop HUD");
}
