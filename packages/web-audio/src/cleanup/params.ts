export const CONTROL_FRAMES = 32

export const NOISE_SPLITS_HZ = [250, 1000, 3000, 6000]
export const NOISE_MAX_SPLIT_RATIO = 0.45
export const NOISE_DEPTH_DB = 24
export const NOISE_ENVELOPE_MS = 20
export const NOISE_WARMUP_MS = 60
export const NOISE_FLOOR_RISE_DB_PER_S = 4
export const NOISE_FLOOR_MIN_POWER = 1e-9
export const NOISE_CLOSED_DB = 4
export const NOISE_OPEN_DB = 10
export const NOISE_ATTACK_MS = 5
export const NOISE_RELEASE_MS = 150

export const VOICE_HIGHPASS_HZ = 80
export const VOICE_HIGHPASS_Q = Math.SQRT1_2
export const VOICE_PRESENCE_HZ = 3200
export const VOICE_PRESENCE_DB = 3
export const VOICE_PRESENCE_Q = 0.9
export const VOICE_THRESHOLD_DB = -18
export const VOICE_RATIO = 2
export const VOICE_KNEE_DB = 6
export const VOICE_ATTACK_MS = 10
export const VOICE_RELEASE_MS = 150
export const VOICE_MAKEUP_DB = 2
