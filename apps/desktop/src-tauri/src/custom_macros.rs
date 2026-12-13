use thiserror::Error;
use uuid::Uuid;

use crate::lan::protocol::{CustomMacro, MacroModifier};

pub const MAX_CUSTOM_MACROS: usize = 8;

pub const ALLOWED_ICONS: [&str; 8] = [
    "record", "mic", "camera", "terminal", "music", "folder", "spark", "keyboard",
];

#[derive(Debug, Error, PartialEq, Eq)]
pub enum CustomMacroError {
    #[error("Maximum of 8 custom macros exceeded")]
    LimitReached,
    #[error("Invalid macro label")]
    InvalidLabel,
    #[error("Invalid macro icon")]
    InvalidIcon,
    #[error("Key is not in the strict allowlist")]
    DisallowedKey,
}

/// Maps strictly allowlisted key identifiers to Windows Virtual-Key (VK) codes.
/// Any key outside this explicit set is rejected — zero shell commands or arbitrary strings.
pub fn key_to_vk(key: &str) -> Option<u16> {
    let norm = key.trim().to_ascii_uppercase();
    if norm.len() == 1 {
        let byte = norm.as_bytes()[0];
        if byte.is_ascii_uppercase() || byte.is_ascii_digit() {
            return Some(u16::from(byte));
        }
        return None;
    }
    match norm.as_str() {
        "F1" => Some(0x70),
        "F2" => Some(0x71),
        "F3" => Some(0x72),
        "F4" => Some(0x73),
        "F5" => Some(0x74),
        "F6" => Some(0x75),
        "F7" => Some(0x76),
        "F8" => Some(0x77),
        "F9" => Some(0x78),
        "F10" => Some(0x79),
        "F11" => Some(0x7A),
        "F12" => Some(0x7B),
        "SPACE" => Some(0x20),
        "ENTER" => Some(0x0D),
        "TAB" => Some(0x09),
        "ESC" => Some(0x1B),
        "UP" => Some(0x26),
        "DOWN" => Some(0x28),
        "LEFT" => Some(0x25),
        "RIGHT" => Some(0x27),
        "HOME" => Some(0x24),
        "END" => Some(0x23),
        "PAGE_UP" => Some(0x21),
        "PAGE_DOWN" => Some(0x22),
        "INSERT" => Some(0x2D),
        "DELETE" => Some(0x2E),
        _ => None,
    }
}

pub fn modifier_to_vk(modifier: MacroModifier) -> u16 {
    match modifier {
        MacroModifier::Ctrl => 0x11,
        MacroModifier::Shift => 0x10,
        MacroModifier::Alt => 0x12,
        MacroModifier::Win => 0x5B,
    }
}

pub fn validate_macro(input: CustomMacro) -> Result<CustomMacro, CustomMacroError> {
    let label = input.label.trim().to_owned();
    if label.is_empty() || label.chars().count() > 36 || label.chars().any(char::is_control) {
        return Err(CustomMacroError::InvalidLabel);
    }
    let icon = input.icon.trim().to_ascii_lowercase();
    if !ALLOWED_ICONS.contains(&icon.as_str()) {
        return Err(CustomMacroError::InvalidIcon);
    }
    let key = input.key.trim().to_ascii_uppercase();
    if key_to_vk(&key).is_none() {
        return Err(CustomMacroError::DisallowedKey);
    }
    let mut modifiers = Vec::with_capacity(4);
    for m in input.modifiers {
        if !modifiers.contains(&m) {
            modifiers.push(m);
        }
    }
    let id = if input.id.is_nil() {
        Uuid::new_v4()
    } else {
        input.id
    };
    Ok(CustomMacro {
        id,
        label,
        icon,
        modifiers,
        key,
    })
}

pub fn validate_macro_list(list: Vec<CustomMacro>) -> Result<Vec<CustomMacro>, CustomMacroError> {
    if list.len() > MAX_CUSTOM_MACROS {
        return Err(CustomMacroError::LimitReached);
    }
    let mut out = Vec::with_capacity(list.len());
    for item in list {
        let valid = validate_macro(item)?;
        if out.iter().any(|existing: &CustomMacro| existing.id == valid.id) {
            out.push(CustomMacro {
                id: Uuid::new_v4(),
                ..valid
            });
        } else {
            out.push(valid);
        }
    }
    Ok(out)
}

pub fn macro_vk_sequence(item: &CustomMacro) -> Option<Vec<u16>> {
    let key_vk = key_to_vk(&item.key)?;
    let mut seq = Vec::with_capacity(item.modifiers.len() + 1);
    for modifier in &item.modifiers {
        let vk = modifier_to_vk(*modifier);
        if !seq.contains(&vk) {
            seq.push(vk);
        }
    }
    seq.push(key_vk);
    Some(seq)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn allowlist_accepts_safe_keys_and_rejects_arbitrary_strings() {
        for key in [
            "A", "Z", "0", "9", "F1", "F12", "SPACE", "ENTER", "TAB", "ESC", "UP", "DOWN", "LEFT",
            "RIGHT", "HOME", "END", "PAGE_UP", "PAGE_DOWN", "INSERT", "DELETE",
        ] {
            assert!(key_to_vk(key).is_some(), "expected {key} to be allowed");
        }
        for bad in [
            "",
            "CMD.EXE",
            "POWERSHELL",
            "F13",
            "F24",
            "CTRL+ALT+DEL",
            "A;rm -rf /",
            "VOLUME_MUTE",
            "PRINTSCREEN",
            " ",
            "\n",
        ] {
            assert!(key_to_vk(bad).is_none(), "expected {bad} to be rejected");
        }
    }

    #[test]
    fn validates_macro_fields_and_enforces_eight_macro_limit() {
        let valid = validate_macro(CustomMacro {
            id: Uuid::new_v4(),
            label: "  Gravar OBS  ".into(),
            icon: "RECORD".into(),
            modifiers: vec![MacroModifier::Ctrl, MacroModifier::Alt, MacroModifier::Ctrl],
            key: "r".into(),
        })
        .expect("valid macro");
        assert_eq!(valid.label, "Gravar OBS");
        assert_eq!(valid.icon, "record");
        assert_eq!(valid.key, "R");
        assert_eq!(valid.modifiers, vec![MacroModifier::Ctrl, MacroModifier::Alt]);
        assert_eq!(macro_vk_sequence(&valid), Some(vec![0x11, 0x12, 0x52]));

        let bad_key = validate_macro(CustomMacro {
            id: Uuid::new_v4(),
            label: "Evil".into(),
            icon: "terminal".into(),
            modifiers: vec![],
            key: "SHUTDOWN".into(),
        });
        assert_eq!(bad_key, Err(CustomMacroError::DisallowedKey));

        let bad_icon = validate_macro(CustomMacro {
            id: Uuid::new_v4(),
            label: "Test".into(),
            icon: "script.exe".into(),
            modifiers: vec![],
            key: "A".into(),
        });
        assert_eq!(bad_icon, Err(CustomMacroError::InvalidIcon));

        let nine: Vec<CustomMacro> = (0..9)
            .map(|idx| CustomMacro {
                id: Uuid::new_v4(),
                label: format!("Macro {idx}"),
                icon: "spark".into(),
                modifiers: vec![MacroModifier::Ctrl],
                key: "F1".into(),
            })
            .collect();
        assert_eq!(
            validate_macro_list(nine),
            Err(CustomMacroError::LimitReached)
        );
    }
}
