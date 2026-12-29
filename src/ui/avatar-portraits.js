import { getAvatar } from "../config/constants.js";

let _clipSeq = 0;

function bgGradient(id, top, bot) {
  return `
    <linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${top}" />
      <stop offset="100%" stop-color="${bot}" />
    </linearGradient>
  `;
}

function drawFaceBase({ skin = "#f8d4b4", blush = true, smile = true }) {
  return `
    <rect x="25" y="42" width="14" height="12" rx="5" fill="${skin}" />
    <ellipse cx="17" cy="34" rx="3.4" ry="4.4" fill="${skin}" />
    <ellipse cx="47" cy="34" rx="3.4" ry="4.4" fill="${skin}" />
    <ellipse cx="32" cy="32.5" rx="14.5" ry="16" fill="${skin}" />
    ${blush ? `<ellipse cx="22.8" cy="36.8" rx="3.3" ry="1.8" fill="#fb7185" opacity="0.38" />
    <ellipse cx="41.2" cy="36.8" rx="3.3" ry="1.8" fill="#fb7185" opacity="0.38" />` : ""}
    <circle cx="26.5" cy="32" r="2.1" fill="#1e293b" />
    <circle cx="37.5" cy="32" r="2.1" fill="#1e293b" />
    <circle cx="25.8" cy="31.2" r="0.7" fill="#fff" />
    <circle cx="36.8" cy="31.2" r="0.7" fill="#fff" />
    <path d="M29.8 35.8 Q32 37.5 34.2 35.8" stroke="#d99a74" stroke-width="1.2" fill="none" stroke-linecap="round" />
    ${smile
      ? `<path d="M26.5 39.2 Q32 44.2 37.5 39.2" stroke="#ffffff" stroke-width="2.1" fill="none" stroke-linecap="round" />
         <path d="M26.3 39 Q32 44.5 37.7 39" stroke="#7c2d12" stroke-width="1.15" fill="none" stroke-linecap="round" />`
      : `<path d="M28 40.2 Q32 42.6 36 40.2" stroke="#7c2d12" stroke-width="1.4" fill="none" stroke-linecap="round" />`}
  `;
}

function drawRoundGlasses(color = "#1f2937") {
  return `
    <g stroke="${color}" stroke-width="1.9" fill="rgba(255,255,255,0.14)">
      <circle cx="26" cy="32" r="5.6" />
      <circle cx="38" cy="32" r="5.6" />
      <line x1="31.6" y1="31.8" x2="32.4" y2="31.8" stroke-width="2" />
      <line x1="17.6" y1="30.8" x2="20.4" y2="31.4" />
      <line x1="43.6" y1="31.4" x2="46.4" y2="30.8" />
    </g>
    <path d="M23.5 29.2 L26 28.4" stroke="#fff" stroke-width="0.9" opacity="0.65" stroke-linecap="round" />
    <path d="M35.5 29.2 L38 28.4" stroke="#fff" stroke-width="0.9" opacity="0.65" stroke-linecap="round" />
  `;
}

function drawRectGlasses(color = "#111827") {
  return `
    <g stroke="${color}" stroke-width="2" fill="rgba(255,255,255,0.12)">
      <rect x="20.2" y="27.8" width="10.4" height="7.4" rx="2.2" />
      <rect x="33.4" y="27.8" width="10.4" height="7.4" rx="2.2" />
      <line x1="30.6" y1="30.6" x2="33.4" y2="30.6" />
      <line x1="17.5" y1="30.2" x2="20.2" y2="30.2" />
      <line x1="43.8" y1="30.2" x2="46.5" y2="30.2" />
    </g>
    <path d="M22 29.5 L25.2 29.5" stroke="#fff" stroke-width="0.9" opacity="0.6" stroke-linecap="round" />
    <path d="M35.2 29.5 L38.4 29.5" stroke="#fff" stroke-width="0.9" opacity="0.6" stroke-linecap="round" />
  `;
}

function drawPortraitBody(id) {
  switch (id) {
    case "olive_bun":
      return `
        <!-- Hair bun behind head -->
        <circle cx="32" cy="11.5" r="7.5" fill="#4a2c1d" />
        <ellipse cx="32" cy="14" rx="13" ry="6" fill="#5b3724" />
        <!-- Olive knit sweater -->
        <path d="M9 64 Q12 48 32 48 Q52 48 55 64 Z" fill="#3f6212" />
        <path d="M22 49 Q32 55 42 49" stroke="#2c450d" stroke-width="3" fill="none" />
        <path d="M18 53 Q32 59 46 53" stroke="#4d7c0f" stroke-width="1.4" fill="none" opacity="0.55" />
        <!-- Gold earrings -->
        <circle cx="16.4" cy="38.2" r="2" fill="none" stroke="#facc15" stroke-width="1.3" />
        <circle cx="47.6" cy="38.2" r="2" fill="none" stroke="#facc15" stroke-width="1.3" />
        ${drawFaceBase({ skin: "#f9d6bc", blush: true, smile: true })}
        <!-- Smooth pulled-back dark brown hair -->
        <path d="M17.5 31 Q17 16 32 16 Q47 16 46.5 31 Q43 22 32 21.5 Q21 22 17.5 31 Z" fill="#4a2c1d" />
        <path d="M24 20 Q32 18.2 40 20.5" stroke="#6c422c" stroke-width="1.4" fill="none" opacity="0.55" />
        <!-- Eyebrows -->
        <path d="M22 26.2 Q26 24.8 29.8 26.2" stroke="#3b2316" stroke-width="1.7" fill="none" stroke-linecap="round" />
        <path d="M34.2 26.2 Q38 24.8 42 26.2" stroke="#3b2316" stroke-width="1.7" fill="none" stroke-linecap="round" />
        ${drawRoundGlasses("#1f2937")}
      `;

    case "bangs_glasses":
      return `
        <!-- Back light-brown hair & side strands -->
        <path d="M14 44 Q13 18 32 16 Q51 18 50 44 L45 50 L19 50 Z" fill="#7c5238" />
        <!-- White tee + denim accent collar -->
        <path d="M9 64 Q12 49 32 49 Q52 49 55 64 Z" fill="#f8fafc" />
        <path d="M24 49 Q32 55 40 49" stroke="#cbd5e1" stroke-width="2.2" fill="none" />
        <path d="M10 64 Q13 55 18 52 L21 64 Z" fill="#3b82f6" opacity="0.82" />
        <path d="M54 64 Q51 55 46 52 L43 64 Z" fill="#3b82f6" opacity="0.82" />
        ${drawFaceBase({ skin: "#fadac2", blush: true, smile: true })}
        <!-- Front bangs (ofina) + side strands -->
        <path d="M17.2 33 Q17 16.5 32 16.5 Q47 16.5 46.8 33 L44.5 35 L43 26.5 L40 27 L38.5 23.5 L34.5 26.5 L32 23 L29.2 26.8 L25.5 23.8 L23.5 27 L20.2 26.5 L19.2 35 Z" fill="#8b5e3c" />
        <!-- Signature pink hair clips -->
        <rect x="20" y="21.2" width="5.4" height="2.4" rx="1.2" fill="#f472b6" transform="rotate(-14 22.7 22.4)" />
        <rect x="38.8" y="21.2" width="5.4" height="2.4" rx="1.2" fill="#f472b6" transform="rotate(14 41.5 22.4)" />
        ${drawRoundGlasses("#1f2937")}
      `;

    case "cap_glasses":
      return `
        <!-- White sporty hoodie with red trim -->
        <path d="M8 64 Q11 47 32 47 Q53 47 56 64 Z" fill="#f1f5f9" />
        <path d="M23 48 Q32 54 41 48" stroke="#ef4444" stroke-width="3" fill="none" />
        <line x1="27" y1="51" x2="27" y2="62" stroke="#cbd5e1" stroke-width="1.6" />
        <line x1="37" y1="51" x2="37" y2="62" stroke="#cbd5e1" stroke-width="1.6" />
        <path d="M14 55 L18 64 M50 55 L46 64" stroke="#ef4444" stroke-width="2.4" stroke-linecap="round" />
        ${drawFaceBase({ skin: "#f4cba8", blush: false, smile: true })}
        <!-- Hair peeking at sides -->
        <path d="M17.5 31 L18.5 24 L21 29 Z" fill="#2d1e15" />
        <path d="M46.5 31 L45.5 24 L43 29 Z" fill="#2d1e15" />
        <!-- Black baseball cap -->
        <path d="M16.5 26 Q17 12.5 32 12.5 Q47 12.5 47.5 26 Z" fill="#18181b" />
        <path d="M14 25.5 Q32 21 50 25.5 Q32 29.2 14 25.5 Z" fill="#09090b" />
        <circle cx="32" cy="12.6" r="1.4" fill="#3f3f46" />
        <path d="M29.5 18.8 L34.5 18.8" stroke="#ef4444" stroke-width="1.8" stroke-linecap="round" />
        <!-- Mustache + chin goatee -->
        <path d="M26 38.6 Q32 36.4 38 38.6 Q32 39.8 26 38.6 Z" fill="#3b2619" />
        <path d="M28.8 43.2 Q32 46.8 35.2 43.2 Q32 44.5 28.8 43.2 Z" fill="#3b2619" />
        ${drawRectGlasses("#111827")}
      `;

    case "grey_hoodie":
      return `
        <!-- Heather grey hoodie -->
        <path d="M8 64 Q11 47 32 47 Q53 47 56 64 Z" fill="#9ca3af" />
        <path d="M20 48 Q32 56 44 48" fill="#6b7280" opacity="0.55" />
        <path d="M22 48 Q32 55 42 48" stroke="#d1d5db" stroke-width="2" fill="none" />
        <line x1="27.5" y1="51.5" x2="27.5" y2="61.5" stroke="#e5e7eb" stroke-width="1.8" stroke-linecap="round" />
        <line x1="36.5" y1="51.5" x2="36.5" y2="61.5" stroke="#e5e7eb" stroke-width="1.8" stroke-linecap="round" />
        <text x="32" y="60.5" text-anchor="middle" font-size="4.6" font-weight="900" fill="#1f2937" letter-spacing="0.4">ESS</text>
        ${drawFaceBase({ skin: "#f5cda9", blush: false, smile: true })}
        <!-- Short cropped dark brown hair -->
        <path d="M17.8 29 Q17 16.5 32 16 Q47 16.5 46.2 29 Q45 21 32 21.5 Q19 21 17.8 29 Z" fill="#3d271a" />
        <path d="M20 20.5 Q32 16.8 44 20.5" fill="#4e3322" />
        <!-- Eyebrows -->
        <path d="M22.2 27.6 Q26 26.2 29.8 27.6" stroke="#311f15" stroke-width="1.9" fill="none" stroke-linecap="round" />
        <path d="M34.2 27.6 Q38 26.2 41.8 27.6" stroke="#311f15" stroke-width="1.9" fill="none" stroke-linecap="round" />
        <!-- Mustache + light chin stubble -->
        <path d="M26.2 38.4 Q32 36.2 37.8 38.4 Q32 39.7 26.2 38.4 Z" fill="#472d1e" />
        <path d="M25.5 43.2 Q32 47.6 38.5 43.2" stroke="#472d1e" stroke-width="1.8" opacity="0.38" fill="none" stroke-linecap="round" />
      `;

    case "cap_baker":
      return `
        <!-- Mini rolling pin peeking diagonally behind shoulder -->
        <g transform="translate(46 43) rotate(36)">
          <rect x="-2.2" y="-12" width="4.4" height="22" rx="1.6" fill="#d9a066" stroke="#7c4a1d" stroke-width="0.9" />
          <rect x="-1.4" y="-15.5" width="2.8" height="4" rx="1" fill="#8b5a2b" />
          <circle cx="0.2" cy="-5" r="2.2" fill="#dc2626" opacity="0.85" />
          <circle cx="-0.6" cy="-1.5" r="1.4" fill="#b91c1c" opacity="0.8" />
        </g>
        <!-- White shirt with red splatters + black open jacket -->
        <path d="M9 64 Q12 47 32 47 Q52 47 55 64 Z" fill="#f8fafc" />
        <circle cx="31" cy="55" r="2.2" fill="#dc2626" opacity="0.82" />
        <circle cx="35.5" cy="58.5" r="1.5" fill="#b91c1c" opacity="0.78" />
        <circle cx="28.5" cy="60.5" r="1.3" fill="#ef4444" opacity="0.75" />
        <path d="M9 64 Q12 47 26 48 L24 64 Z" fill="#18181b" />
        <path d="M55 64 Q52 47 38 48 L40 64 Z" fill="#18181b" />
        <path d="M25.5 48 L23.5 64" stroke="#f97316" stroke-width="1.3" />
        <path d="M38.5 48 L40.5 64" stroke="#f97316" stroke-width="1.3" />
        ${drawFaceBase({ skin: "#f6cfa9", blush: false, smile: true })}
        <!-- Hair peeking at sides -->
        <path d="M17.5 31 L18.5 24 L21 29 Z" fill="#3a2618" />
        <path d="M46.5 31 L45.5 24 L43 29 Z" fill="#3a2618" />
        <!-- Black baseball cap (no glasses!) -->
        <path d="M16.2 26 Q17 12.2 32 12.2 Q47 12.2 47.8 26 Z" fill="#1f2937" />
        <path d="M13.5 25.5 Q32 20.8 50.5 25.5 Q32 29.4 13.5 25.5 Z" fill="#0f172a" />
        <circle cx="32" cy="12.4" r="1.4" fill="#475569" />
        <!-- Eyebrows + mustache -->
        <path d="M22.5 27.6 Q26 26.2 29.8 27.8" stroke="#3a2618" stroke-width="1.8" fill="none" stroke-linecap="round" />
        <path d="M34.2 27.8 Q38 26.2 41.5 27.6" stroke="#3a2618" stroke-width="1.8" fill="none" stroke-linecap="round" />
        <path d="M26 38.4 Q32 36.1 38 38.4 Q32 39.8 26 38.4 Z" fill="#4b301f" />
      `;

    case "officer":
      return `
        <!-- Olive-brown uniform jacket with brass buttons -->
        <path d="M8 64 Q11 47 32 47 Q53 47 56 64 Z" fill="#5c5339" />
        <path d="M24 47 L32 58 L40 47" fill="#3f3a27" />
        <polygon points="32,50 29.6,59 32,62 34.4,59" fill="#3f3a27" />
        <path d="M19 48 L27 56 M45 48 L37 56" stroke="#473f2a" stroke-width="2" />
        <circle cx="32" cy="57.5" r="1.7" fill="#facc15" />
        <circle cx="32" cy="62" r="1.7" fill="#facc15" />
        <rect x="16.5" y="55" width="7" height="5" rx="1" fill="#4b432d" stroke="#3a3423" stroke-width="0.8" />
        <rect x="40.5" y="55" width="7" height="5" rx="1" fill="#4b432d" stroke="#3a3423" stroke-width="0.8" />
        ${drawFaceBase({ skin: "#f7d4b6", blush: false, smile: false })}
        <!-- Tidy short brown hair -->
        <path d="M18 30 L18.5 23 L22 25 L21.5 30 Z" fill="#5a3e28" />
        <path d="M46 30 L45.5 23 L42 25 L42.5 30 Z" fill="#5a3e28" />
        <!-- Peaked military officer cap -->
        <path d="M12.5 21 Q32 9 51.5 21 L47.5 26 L16.5 26 Z" fill="#6b5e3f" stroke="#463e28" stroke-width="1" />
        <rect x="16" y="22.8" width="32" height="3.2" fill="#3b3523" />
        <path d="M15.5 26 Q32 23 48.5 26 Q32 30.2 15.5 26 Z" fill="#1f1b13" />
        <!-- Gold star / winged badge -->
        <path d="M26 19.2 L32 17.5 L38 19.2 L32 21.4 Z" fill="#facc15" />
        <circle cx="32" cy="19.3" r="2.1" fill="#eab308" stroke="#78350f" stroke-width="0.7" />
        <!-- Clean brows -->
        <path d="M22.5 28.4 Q26 27.4 29.8 28.4" stroke="#4a3322" stroke-width="1.5" fill="none" stroke-linecap="round" />
        <path d="M34.2 28.4 Q38 27.4 41.5 28.4" stroke="#4a3322" stroke-width="1.5" fill="none" stroke-linecap="round" />
      `;

    case "blonde_dots":
      return `
        <!-- Long wavy golden-blonde hair back -->
        <path d="M13 54 Q10 34 15 21 Q22 12 32 12 Q42 12 49 21 Q54 34 51 54 Q45 58 40 52 L24 52 Q19 58 13 54 Z" fill="#d9b066" />
        <!-- Sky-blue polka-dot dress -->
        <path d="M9 64 Q12 49 32 49 Q52 49 55 64 Z" fill="#93c5fd" />
        <path d="M22 49 Q32 54.5 42 49" stroke="#60a5fa" stroke-width="2" fill="none" />
        <g fill="#1e3a8a">
          <circle cx="19" cy="57" r="1.4" />
          <circle cx="26" cy="55.5" r="1.4" />
          <circle cx="32" cy="59.5" r="1.4" />
          <circle cx="38" cy="55.5" r="1.4" />
          <circle cx="45" cy="57" r="1.4" />
          <circle cx="22.5" cy="61.5" r="1.4" />
          <circle cx="41.5" cy="61.5" r="1.4" />
        </g>
        ${drawFaceBase({ skin: "#fbe0cb", blush: true, smile: true })}
        <!-- Wavy blonde front framing strands -->
        <path d="M16 40 Q14 22 25 16 Q32 14 39 16 Q50 22 48 40 L45.2 46 Q46 31 41 25 Q35 21.5 32 21 Q29 21.5 23 25 Q18 31 18.8 46 Z" fill="#e5c17b" />
        <path d="M21 20 Q28 17 32 20.5" stroke="#c79a4b" stroke-width="1.3" fill="none" />
        <!-- Dark navy ribbon bow fascinator -->
        <g transform="translate(22.5 16) rotate(-22)">
          <path d="M-8 -4 Q-2 -6 0 0 Q-2 6 -8 4 Z" fill="#172554" />
          <path d="M8 -4 Q2 -6 0 0 Q2 6 8 4 Z" fill="#1e3a8a" />
          <circle cx="0" cy="0" r="2.6" fill="#0f172a" />
        </g>
        <path d="M22.5 27.6 Q26 26.2 29.8 27.6" stroke="#a17b43" stroke-width="1.4" fill="none" stroke-linecap="round" />
        <path d="M34.2 27.6 Q38 26.2 41.8 27.6" stroke="#a17b43" stroke-width="1.4" fill="none" stroke-linecap="round" />
      `;

    case "beard_yellow":
    default:
      return `
        <!-- Back longer light-brown hair -->
        <path d="M14 42 Q12 18 32 15 Q52 18 50 42 L45 45 L19 45 Z" fill="#8b6340" />
        <!-- Mustard-yellow hoodie with open grey/blue-striped jacket sides -->
        <path d="M9 64 Q12 47 32 47 Q52 47 55 64 Z" fill="#eab308" />
        <path d="M9 64 Q12 47 20 48 L19 64 Z" fill="#64748b" />
        <path d="M55 64 Q52 47 44 48 L45 64 Z" fill="#64748b" />
        <rect x="9" y="56" width="10" height="4" fill="#38bdf8" />
        <rect x="45" y="56" width="10" height="4" fill="#38bdf8" />
        <line x1="27.5" y1="50" x2="27.5" y2="59" stroke="#fef08a" stroke-width="1.6" stroke-linecap="round" />
        <line x1="36.5" y1="50" x2="36.5" y2="59" stroke="#fef08a" stroke-width="1.6" stroke-linecap="round" />
        <rect x="29.5" y="56.5" width="5" height="4.2" rx="1" fill="#92400e" />
        ${drawFaceBase({ skin: "#f4cca6", blush: false, smile: true })}
        <!-- Full brown beard & mustache -->
        <path d="M18.2 35 Q19 48.5 32 49.5 Q45 48.5 45.8 35 Q43 42.5 32 42.5 Q21 42.5 18.2 35 Z" fill="#6e472b" />
        <path d="M25.2 38.2 Q32 35.8 38.8 38.2 Q32 40.4 25.2 38.2 Z" fill="#59361e" />
        <path d="M27.2 39.8 Q32 42.4 36.8 39.8" stroke="#ffffff" stroke-width="1.9" fill="none" stroke-linecap="round" />
        <!-- Swept-back longer light-brown hair -->
        <path d="M17.2 31 Q17 15.8 32 15.5 Q47 15.8 46.8 31 Q43 21.8 32 21.5 Q21 21.8 17.2 31 Z" fill="#9a6f48" />
        <path d="M22 20 Q32 17.2 42 20" stroke="#b98a5b" stroke-width="1.4" fill="none" opacity="0.6" />
        ${drawRoundGlasses("#1f2937")}
      `;
  }
}

export function renderAvatarPortrait(avatarId, size = 44) {
  const av = getAvatar(avatarId);
  const seq = ++_clipSeq;
  const clipId = `av-clip-${av.id}-${size}-${seq}`;
  const gradId = `av-bg-${av.id}-${size}-${seq}`;

  return `<svg class="av-portrait" width="${size}" height="${size}" viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${av.name}">
    <defs>
      ${bgGradient(gradId, `${av.hex}44`, "#0f172a")}
      <clipPath id="${clipId}"><circle cx="32" cy="32" r="29.5" /></clipPath>
    </defs>
    <circle cx="32" cy="32" r="30.5" fill="url(#${gradId})" />
    <g clip-path="url(#${clipId})">${drawPortraitBody(av.id)}</g>
    <circle cx="32" cy="32" r="29.8" fill="none" stroke="${av.hex}" stroke-width="3.2" />
  </svg>`;
}
