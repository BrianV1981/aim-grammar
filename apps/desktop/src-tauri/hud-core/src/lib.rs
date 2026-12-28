//! Pure-Rust core logic for the AIM Grammar System-Wide Desktop Hotkey HUD.
//! Kept free of OS/GUI bindings so it can be unit-tested on every host and CI runner.

use serde::{Deserialize, Serialize};

pub const DEFAULT_HOTKEY: &str = "Alt+Shift+G";
pub const MAX_UNDO_HISTORY: usize = 32;

/// Payload emitted to the HUD WebView when the global hotkey captures text.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct HudCapturePayload {
    pub text: String,
    pub captured_from_clipboard: bool,
    pub had_prior_clipboard: bool,
    pub hotkey: String,
}

/// Outcome of an apply or cancel operation returned by `ClipboardSession`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ClipboardActionPlan {
    /// Text to place on the system clipboard right now (if any).
    pub write_now: Option<String>,
    /// Prior clipboard content to restore after paste-back completes (if requested).
    pub restore_after: Option<String>,
    /// Delay in milliseconds before restoring `restore_after` so the target app finishes pasting.
    pub restore_delay_ms: u64,
    /// Whether the HUD window should hide after this action.
    pub hide_hud: bool,
}

/// Clipboard-preserving capture/restore session guard.
///
/// Invariant: whenever the user triggers `Alt+Shift+G`, their prior clipboard text is
/// snapshotted so cancelling or applying with `restore_prior = true` never permanently
/// clobbers whatever they had copied earlier.
#[derive(Debug, Default, Clone)]
pub struct ClipboardSession {
    prior_clipboard: Option<String>,
    captured_text: Option<String>,
    active: bool,
}

impl ClipboardSession {
    pub fn new() -> Self {
        Self::default()
    }

    /// Snapshot the existing clipboard before opening or updating the HUD.
    pub fn begin_capture(&mut self, current_clipboard: Option<String>) -> HudCapturePayload {
        let normalized = current_clipboard
            .as_deref()
            .map(str::to_string)
            .filter(|s| !s.is_empty());

        // Only overwrite prior_clipboard if starting a fresh session; repeated hotkey presses
        // while the HUD is active preserve the original pre-HUD clipboard snapshot.
        if !self.active {
            self.prior_clipboard = normalized.clone();
        }
        self.active = true;
        self.captured_text = normalized.clone();

        HudCapturePayload {
            text: normalized.clone().unwrap_or_default(),
            captured_from_clipboard: normalized.is_some(),
            had_prior_clipboard: self.prior_clipboard.is_some(),
            hotkey: DEFAULT_HOTKEY.to_string(),
        }
    }

    /// Plan an Apply operation: write `fixed_text` to clipboard, optionally schedule restoration
    /// of the user's original clipboard after paste-back, and close the active session.
    pub fn plan_apply(&mut self, fixed_text: String, restore_prior: bool) -> ClipboardActionPlan {
        let prior = self.prior_clipboard.take();
        self.captured_text = None;
        self.active = false;

        let restore_after = if restore_prior {
            prior.filter(|p| p != &fixed_text)
        } else {
            None
        };

        ClipboardActionPlan {
            write_now: Some(fixed_text),
            restore_delay_ms: if restore_after.is_some() { 350 } else { 0 },
            restore_after,
            hide_hud: true,
        }
    }

    /// Plan a Cancel/Dismiss operation: restore the original clipboard if it was captured
    /// and hide the HUD without altering user clipboard state.
    pub fn plan_cancel(&mut self) -> ClipboardActionPlan {
        let prior = self.prior_clipboard.take();
        self.captured_text = None;
        self.active = false;

        ClipboardActionPlan {
            write_now: prior,
            restore_after: None,
            restore_delay_ms: 0,
            hide_hud: true,
        }
    }

    pub fn is_active(&self) -> bool {
        self.active
    }

    pub fn prior_clipboard(&self) -> Option<&str> {
        self.prior_clipboard.as_deref()
    }
}

/// Non-destructive bounded Undo stack for HUD edits.
#[derive(Debug, Default, Clone)]
pub struct UndoRing {
    snapshots: Vec<String>,
    max_entries: usize,
}

impl UndoRing {
    pub fn new(max_entries: usize) -> Self {
        Self {
            snapshots: Vec::new(),
            max_entries: max_entries.max(1),
        }
    }

    pub fn push(&mut self, text: impl Into<String>) {
        let next = text.into();
        if self.snapshots.last().is_some_and(|last| last == &next) {
            return;
        }
        if self.snapshots.len() >= self.max_entries {
            self.snapshots.remove(0);
        }
        self.snapshots.push(next);
    }

    pub fn pop(&mut self) -> Option<String> {
        self.snapshots.pop()
    }

    pub fn len(&self) -> usize {
        self.snapshots.len()
    }

    pub fn is_empty(&self) -> bool {
        self.snapshots.is_empty()
    }

    pub fn clear(&mut self) {
        self.snapshots.clear();
    }
}

/// Strict zero-WAN egress validator for optional local AI endpoints (Ollama / LM Studio).
/// Permits ONLY loopback hosts (`127.0.0.1`, `localhost`, `[::1]`) over `http://` or `https://`.
pub fn is_loopback_endpoint(raw_url: &str) -> bool {
    let trimmed = raw_url.trim();
    let rest = if let Some(r) = trimmed.strip_prefix("http://") {
        r
    } else if let Some(r) = trimmed.strip_prefix("https://") {
        r
    } else {
        return false;
    };

    // Reject credentials/userinfo injection like `http://127.0.0.1@evil.example`
    let authority = rest.split('/').next().unwrap_or("");
    if authority.contains('@') || authority.is_empty() {
        return false;
    }

    let host = if authority.starts_with('[') {
        match authority.find(']') {
            Some(end) => &authority[..=end],
            None => return false,
        }
    } else {
        authority.split(':').next().unwrap_or("")
    };

    let lower = host.to_ascii_lowercase();
    lower == "localhost"
        || lower == "[::1]"
        || lower == "127.0.0.1"
        || (lower.starts_with("127.") && is_valid_ipv4_loopback(&lower))
}

fn is_valid_ipv4_loopback(host: &str) -> bool {
    let parts: Vec<&str> = host.split('.').collect();
    if parts.len() != 4 || parts[0] != "127" {
        return false;
    }
    parts.iter().all(|octet| octet.parse::<u8>().is_ok())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn capture_apply_restores_original_clipboard_when_requested() {
        let mut session = ClipboardSession::new();
        let payload = session.begin_capture(Some("We should of shipped yesterday.".to_string()));
        assert!(session.is_active());
        assert!(payload.captured_from_clipboard);
        assert!(payload.had_prior_clipboard);
        assert_eq!(payload.hotkey, DEFAULT_HOTKEY);

        let plan = session.plan_apply("We should have shipped yesterday.".to_string(), true);
        assert!(!session.is_active());
        assert_eq!(
            plan.write_now.as_deref(),
            Some("We should have shipped yesterday.")
        );
        assert_eq!(
            plan.restore_after.as_deref(),
            Some("We should of shipped yesterday.")
        );
        assert!(plan.restore_delay_ms >= 200);
        assert!(plan.hide_hud);
    }

    #[test]
    fn copy_and_close_keeps_fixed_text_on_clipboard() {
        let mut session = ClipboardSession::new();
        session.begin_capture(Some("old draft".to_string()));
        let plan = session.plan_apply("fixed draft".to_string(), false);
        assert_eq!(plan.write_now.as_deref(), Some("fixed draft"));
        assert_eq!(plan.restore_after, None);
        assert_eq!(plan.restore_delay_ms, 0);
        assert!(plan.hide_hud);
    }

    #[test]
    fn repeated_capture_while_active_preserves_original_prior_snapshot() {
        let mut session = ClipboardSession::new();
        session.begin_capture(Some("original user secret".to_string()));
        session.begin_capture(Some("second capture".to_string()));
        assert_eq!(session.prior_clipboard(), Some("original user secret"));

        let cancel = session.plan_cancel();
        assert_eq!(cancel.write_now.as_deref(), Some("original user secret"));
        assert!(!session.is_active());
    }

    #[test]
    fn empty_clipboard_capture_handles_gracefully() {
        let mut session = ClipboardSession::new();
        let payload = session.begin_capture(Some(String::new()));
        assert!(!payload.captured_from_clipboard);
        assert!(!payload.had_prior_clipboard);
        assert_eq!(payload.text, "");

        let cancel = session.plan_cancel();
        assert_eq!(cancel.write_now, None);
        assert!(cancel.hide_hud);
    }

    #[test]
    fn undo_ring_deduplicates_and_bounds_entries() {
        let mut ring = UndoRing::new(2);
        ring.push("v1");
        ring.push("v1"); // duplicate ignored
        ring.push("v2");
        ring.push("v3"); // evicts v1
        assert_eq!(ring.len(), 2);
        assert_eq!(ring.pop().as_deref(), Some("v3"));
        assert_eq!(ring.pop().as_deref(), Some("v2"));
        assert_eq!(ring.pop(), None);
    }

    #[test]
    fn loopback_guard_allows_only_local_loopback_endpoints() {
        assert!(is_loopback_endpoint("http://127.0.0.1:11434"));
        assert!(is_loopback_endpoint("http://localhost:11434/api/chat"));
        assert!(is_loopback_endpoint("http://[::1]:1234/v1"));
        assert!(is_loopback_endpoint("http://127.0.1.1:8080"));

        // Strictly block all WAN, LAN, file, and userinfo-spoofing URLs
        assert!(!is_loopback_endpoint("https://api.openai.com/v1"));
        assert!(!is_loopback_endpoint("https://generativelanguage.googleapis.com"));
        assert!(!is_loopback_endpoint("http://192.168.1.50:11434"));
        assert!(!is_loopback_endpoint("http://127.0.0.1@evil.com/v1"));
        assert!(!is_loopback_endpoint("http://localhost.evil.com:11434"));
        assert!(!is_loopback_endpoint("file:///etc/passwd"));
        assert!(!is_loopback_endpoint(""));
    }
}
