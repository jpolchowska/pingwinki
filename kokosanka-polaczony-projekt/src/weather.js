const forecastUrl = new URL('https://api.open-meteo.com/v1/forecast');
forecastUrl.search = new URLSearchParams({
  latitude: '54.352',
  longitude: '18.6466',
  timezone: 'Europe/Warsaw',
  current: 'temperature_2m,weather_code,precipitation,wind_speed_10m',
  hourly: 'temperature_2m,precipitation_probability,weather_code',
  daily: 'weather_code,temperature_2m_min,temperature_2m_max,precipitation_probability_max',
  forecast_days: '7',
});

export function asksAboutWeather(question, language) {
  return /pogod|prognoz|temperatur|stopni|opad|deszcz|pada|śnieg|wiatr|mróz|słonecz|paras[oó]l/i.test(question) ||
    (language === 'en' && /\b(weather|forecast|rain(?:ing)?|snow(?:ing)?|windy|umbrella|sunny)\b/i.test(question));
}

let cached;

export async function weatherContext(today) {
  const now = Date.now();
  if (cached?.until > now && cached.date === today) return cached.result;
  try {
    const response = await fetch(forecastUrl, { signal: AbortSignal.timeout(6000) });
    if (!response.ok) throw new Error('Błąd prognozy');
    const { current, hourly, daily } = await response.json();
    if (current?.time?.slice(0, 10) !== today || daily?.time?.[0] !== today ||
        !Number.isFinite(current.temperature_2m)) throw new Error('Brak aktualnych danych dla Gdańska');
    const forecast = daily.time.map((date, index) => ({
      date, code: daily.weather_code[index], minC: daily.temperature_2m_min[index],
      maxC: daily.temperature_2m_max[index], rainProbability: daily.precipitation_probability_max[index],
    }));
    const nextHours = hourly.time.flatMap((time, index) => time >= current.time ? [{
      time, temperatureC: hourly.temperature_2m[index], rainProbability: hourly.precipitation_probability[index],
      code: hourly.weather_code[index],
    }] : []).slice(0, 24);
    const context = [
      'Aktualna prognoza dla Gdańska z Open-Meteo (czas Europe/Warsaw). Temperatury w °C, opady bieżące w mm, wiatr w km/h i prawdopodobieństwo opadów w %. Podaj dane dla terminu z pytania i oznacz prognozę jako prognozę.',
      'Kody WMO: 0 jasno, 1–3 zachmurzenie, 45–48 mgła, 51–57 mżawka, 61–67 deszcz, 71–77 śnieg, 80–82 przelotny deszcz, 85–86 przelotny śnieg, 95–99 burza.',
      'Źródło: https://open-meteo.com/. Nie interpretuj braku wartości jako zerowej szansy opadów. Dla dat i godzin poza danymi powiedz, że prognoza nie jest dostępna.',
      JSON.stringify({ current, nextHours, forecast }),
    ].join('\n');
    const result = { context, current, forecast, nextHours };
    cached = { date: today, until: now + 5 * 60 * 1000, result };
    return result;
  } catch {
    return { context: 'Prognoza Open-Meteo jest niedostępna dla dnia aplikacji. Jeśli pytanie dotyczy pogody, powiedz wprost, że nie możesz jej teraz sprawdzić. Nie zgaduj i nie używaj wcześniejszych prognoz.' };
  }
}
