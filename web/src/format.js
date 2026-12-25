// Formats des marins : degrés et minutes, heure universelle (UTC, notée « Z »).
function angle(value, digits, [positive, negative]) {
  const minutes = Math.round(Math.abs(value) * 600) / 10;
  const degrees = String(Math.floor(minutes / 60)).padStart(digits, "0");
  const rest = (minutes % 60).toFixed(1).padStart(4, "0").replace(".", ",");
  return `${degrees}°${rest}′${value < 0 ? negative : positive}`;
}

export function formatPosition([lon, lat]) {
  return `${angle(lat, 2, "NS")}  ${angle(lon, 3, "EW")}`;
}

/** Exemple : 25/12/2026 16:54Z */
export function formatTime(date) {
  const [day, time] = new Date(date).toISOString().split("T");
  return `${day.split("-").reverse().join("/")} ${time.slice(0, 5)}Z`;
}
