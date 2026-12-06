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
//!
//! The hand (step 2): its 21 points steadied, and the pinch read from them.
//!   hand_in_ptr()  63 numbers to fill (x, y, z of each point, as the hand finder gives them)
//!   hand_update(t_ms) -> 1 if pinching      hand_out_ptr(): the steadied 63      hand_ratio(): thumb to index over hand size
//!   hand_lost()   the hand has gone (the next look starts afresh)
//!
//! Sharp letters (step 3): a distance field from a sheet of letters drawn large.
//!   sdf_alloc(w, h) -> where to write the sheet's coverage (w * h bytes, 0 to 255)
//!   sdf_make(w, h, spread) -> where the field is (w * h bytes: 128 on the edge, higher inside)

mod head;
mod hand;
mod sdf;
pub use sdf::Sdf;
pub use head::Head;
pub use hand::Hand;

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
pub extern "C" fn head_reset() { unsafe { (*core::ptr::addr_of_mut!(HEAD)).reset() } }

#[no_mangle]
pub extern "C" fn head_rate() -> f64 { unsafe { (*core::ptr::addr_of!(HEAD)).rate_deg() } }

#[no_mangle]
pub extern "C" fn head_set_max_lead(ms: f64) { unsafe { (*core::ptr::addr_of_mut!(HEAD)).max_lead = ms.max(0.0).min(100.0) } }

static mut HAND: Hand = Hand::new();
#[no_mangle]
pub extern "C" fn hand_in_ptr() -> *mut f64 { unsafe { (*core::ptr::addr_of_mut!(HAND)).raw.as_mut_ptr() } }
#[no_mangle]
pub extern "C" fn hand_out_ptr() -> *const f64 { unsafe { (*core::ptr::addr_of!(HAND)).out.as_ptr() } }
#[no_mangle]
pub extern "C" fn hand_update(t: f64) -> i32 { unsafe { (*core::ptr::addr_of_mut!(HAND)).update(t) as i32 } }
#[no_mangle]
pub extern "C" fn hand_ratio() -> f64 { unsafe { (*core::ptr::addr_of!(HAND)).ratio } }
#[no_mangle]
pub extern "C" fn hand_lost() { unsafe { (*core::ptr::addr_of_mut!(HAND)).lost() } }

static mut SDF: Sdf = Sdf::new();
#[no_mangle]
pub extern "C" fn sdf_alloc(w: u32, h: u32) -> *mut u8 { unsafe { (*core::ptr::addr_of_mut!(SDF)).alloc(w as usize, h as usize) } }
#[no_mangle]
pub extern "C" fn sdf_make(w: u32, h: u32, spread: f64) -> *const u8 { unsafe { let s = &mut *core::ptr::addr_of_mut!(SDF); s.make(w as usize, h as usize, spread); s.output.as_ptr() } }
