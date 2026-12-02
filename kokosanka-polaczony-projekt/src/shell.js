const handset = matchMedia('(max-width:500px) and (pointer:coarse)');

export function scale() {
  return handset.matches ? 1 : Math.min(1, (innerHeight - 24) / 868, (innerWidth - 24) / 414);
}

export function initShell() {
  const holder = document.querySelector('.holder');
  const clock = document.querySelector('.clock');
  const fit = () => holder.style.setProperty('--s', scale());
  const tick = () => {
    clock.textContent = new Date().toLocaleTimeString('pl-PL', {
      hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Warsaw',
    });
  };
  addEventListener('resize', fit);
  fit();
  tick();
  setInterval(tick, 15000);
  return holder;
}
