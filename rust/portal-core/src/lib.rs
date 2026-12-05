//! The number work of VR Portal (WebGPU), compiled to WebAssembly and run inside the background threads.
//! Plain exported functions (no glue library): numbers in, numbers out through a small shared buffer.
//!
//! Head prediction (step 1). The motion sensor's reading is a little old by the time a picture reaches the screen. This
//! keeps the last readings, works out how fast and about which axis the head is turning (over the last 40 ms or so,
//! smoothed), and gives the head's turn as it will be at a chosen moment, a few tens of milliseconds ahead.
//!   head_push(t_ms, x, y, z, w)   a reading: its time (ms, any one clock) and the turn as a unit quaternion
//!   head_at(t_ms) -> 1 or 0       the turn at t_ms into out_ptr()[0..4] (x, y, z, w); 0 if there is no reading yet
//!   head_rate() -> degrees a second, how fast the head is turning now
//!   head_set_max_lead(ms)         the furthest ahead it will guess (40 ms unless set)

mod head;
pub use head::Head;

static mut HEAD: Head = Head::new();
static mut OUT: [f64; 4] = [0.0; 4];

#[no_mangle]
pub extern "C" fn out_ptr() -> *const f64 { core::ptr::addr_of!(OUT) as *const f64 }

#[no_mangle]
pub extern "C" fn head_push(t: f64, x: f64, y: f64, z: f64, w: f64) { unsafe { (*core::ptr::addr_of_mut!(HEAD)).push(t, [x, y, z, w]) } }

#[no_mangle]
pub extern "C" fn head_at(t: f64) -> i32 {
    unsafe {
        match (*core::ptr::addr_of!(HEAD)).at(t) { Some(q) => { *core::ptr::addr_of_mut!(OUT) = q; 1 } None => 0 }
    }
}

#[no_mangle]
pub extern "C" fn head_rate() -> f64 { unsafe { (*core::ptr::addr_of!(HEAD)).rate_deg() } }

#[no_mangle]
pub extern "C" fn head_set_max_lead(ms: f64) { unsafe { (*core::ptr::addr_of_mut!(HEAD)).max_lead = ms.max(0.0).min(100.0) } }
