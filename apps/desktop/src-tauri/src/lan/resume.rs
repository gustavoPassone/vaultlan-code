use std::sync::Arc;

use tauri::{AppHandle, Manager};
use tokio::sync::Notify;
use windows_sys::Win32::{
    Foundation::{HWND, LPARAM, LRESULT, WPARAM},
    UI::{
        Shell::{DefSubclassProc, RemoveWindowSubclass, SetWindowSubclass},
        WindowsAndMessaging::{WM_NCDESTROY, WM_POWERBROADCAST},
    },
};

const SUBCLASS_ID: usize = 1;
const RESUME_FROM_SUSPEND: usize = 0x0007;
const RESUME_AUTOMATIC: usize = 0x0012;

pub fn install(app: &AppHandle, notice: Arc<Notify>) {
    let Some(window) = app.get_webview_window(crate::MAIN_WINDOW) else {
        return;
    };
    let Ok(hwnd) = window.hwnd() else { return };
    let notice = Arc::into_raw(notice);
    // Tauri setup runs on the thread owning the HWND. The subclass owns one Arc.
    unsafe {
        if SetWindowSubclass(hwnd.0, Some(on_message), SUBCLASS_ID, notice as usize) == 0 {
            drop(Arc::from_raw(notice));
        }
    }
}

unsafe extern "system" fn on_message(
    hwnd: HWND,
    message: u32,
    wparam: WPARAM,
    lparam: LPARAM,
    id: usize,
    data: usize,
) -> LRESULT {
    // Windows passes back the owned Arc until the subclass is removed.
    unsafe {
        let notice = data as *const Notify;
        if message == WM_POWERBROADCAST && matches!(wparam, RESUME_FROM_SUSPEND | RESUME_AUTOMATIC)
        {
            (*notice).notify_one();
        }
        if message == WM_NCDESTROY {
            RemoveWindowSubclass(hwnd, Some(on_message), id);
            drop(Arc::from_raw(notice));
        }
        DefSubclassProc(hwnd, message, wparam, lparam)
    }
}
