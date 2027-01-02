use core::ffi::{c_char, c_void, CStr};
use core::panic::{Location, PanicInfo};

type Note = unsafe extern "C" fn(*const c_char, *const c_char);

const RTLD_LAZY: i32 = 1;

#[link(name = "dl")]
extern "C" {
    fn dlopen(name: *const c_char, flags: i32) -> *mut c_void;
    fn dlsym(library: *mut c_void, name: *const c_char) -> *mut c_void;
}

pub(super) fn note(info: &PanicInfo) {
    let (Some(place), Some(note)) = (info.location(), recorder()) else {
        return;
    };
    let mut text = Text {
        bytes: [0; 256],
        length: 0,
    };
    text.push(info.message().as_str().unwrap_or("Panic").as_bytes());
    text.push(b" (");
    text.push(file(place).as_bytes());
    text.push(b":");
    text.push_number(place.line());
    text.push(b")");
    if let Ok(text) = CStr::from_bytes_until_nul(&text.bytes) {
        unsafe { note(c"RustPanic".as_ptr(), text.as_ptr()) };
    }
}

fn recorder() -> Option<Note> {
    unsafe {
        let library = dlopen(c"libnexocrash.so".as_ptr(), RTLD_LAZY);
        if library.is_null() {
            return None;
        }
        let found = dlsym(library, c"nexo_crash_note".as_ptr());
        (!found.is_null()).then(|| core::mem::transmute::<*mut c_void, Note>(found))
    }
}

fn file<'a>(place: &Location<'a>) -> &'a str {
    let file = place.file();
    file.rmatch_indices('/')
        .nth(2)
        .map_or(file, |(slash, _)| &file[slash + 1..])
}

struct Text {
    bytes: [u8; 256],
    length: usize,
}

impl Text {
    fn push(&mut self, part: &[u8]) {
        let last = self.bytes.len() - 1;
        for (target, byte) in self.bytes[..last].iter_mut().skip(self.length).zip(part) {
            *target = *byte;
            self.length += 1;
        }
    }

    fn push_number(&mut self, number: u32) {
        if number >= 10 {
            self.push_number(number / 10);
        }
        self.push(&[b'0' + (number % 10) as u8]);
    }
}
