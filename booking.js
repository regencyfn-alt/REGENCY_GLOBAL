(() => {
  const form = document.querySelector('#meeting-request');
  if (!form) return;

  const {date, time, zone, service} = form.elements;
  const draft = document.querySelector('#meeting-draft');
  const emailLink = document.querySelector('#meeting-mailto');
  const summary = document.querySelector('#meeting-summary');
  const copyText = document.querySelector('#meeting-copy-text');
  const copyStatus = document.querySelector('#meeting-copy-status');
  const recipient = 'admin@regency.global';

  const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const fallbackZones = ['UTC', 'Africa/Accra', 'Africa/Cairo', 'Africa/Johannesburg', 'Africa/Lagos',
    'Africa/Nairobi', 'America/New_York', 'Asia/Dubai', 'Europe/London'];
  const zones = new Set([localZone, ...fallbackZones, ...(Intl.supportedValuesOf?.('timeZone') || [])]);
  for (const id of [...zones].sort()) {
    zone.add(new Option(id.replaceAll('_', ' ').replaceAll('/', ' / '), id));
  }
  zone.value = localZone;

  const topic = new URLSearchParams(location.search).get('service');
  const aliases = new Map([
    ['ai-video-production', 'video-production'],
    ['motion', 'video-production'],
    ['website-maintenance', 'web-development']
  ]);
  const selection = aliases.get(topic) || topic;
  if ([...service.options].some(option => option.value === selection)) service.value = selection;

  function validateTime() {
    const formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone: zone.value, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
    });
    const parts = Object.fromEntries(formatter.formatToParts(new Date()).map(part => [part.type, part.value]));
    const today = parts.year + '-' + parts.month + '-' + parts.day;
    date.min = today;
    const elapsed = date.value === today && time.value && time.value <= parts.hour + ':' + parts.minute;
    time.setCustomValidity(elapsed ? 'Choose a later time in the selected time zone.' : '');
  }

  function resetDraft() {
    draft.hidden = true;
    emailLink.href = 'mailto:' + recipient;
    copyStatus.textContent = '';
    copyText.value = '';
    copyText.hidden = true;
    validateTime();
  }

  form.addEventListener('input', resetDraft);
  form.addEventListener('change', resetDraft);
  form.addEventListener('submit', event => {
    event.preventDefault();
    validateTime();
    if (!form.reportValidity()) return;

    const displayDate = new Intl.DateTimeFormat(undefined, {dateStyle: 'long', timeZone: 'UTC'})
      .format(new Date(date.value + 'T12:00:00Z'));
    const preferred = displayDate + ' at ' + time.value + ' (' + zone.value + ')';
    const subject = 'Meeting request · ' + service.selectedOptions[0].text;
    const lines = ['Hello Regency team,', '', 'I would like to arrange a meeting.', 'Preferred time: ' + preferred];
    if (service.value) lines.push('Topic: ' + service.selectedOptions[0].text);
    const body = lines.join('\r\n');
    emailLink.href = 'mailto:' + recipient + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
    copyText.value = 'To: ' + recipient + '\nSubject: ' + subject + '\n\n' + body;
    copyStatus.textContent = '';
    copyText.hidden = true;
    summary.textContent = 'Requested time: ' + preferred + '.';
    draft.hidden = false;
    draft.focus();
    emailLink.click();
  });

  document.querySelector('#meeting-copy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(copyText.value);
      copyStatus.textContent = 'Request copied.';
    } catch {
      copyText.hidden = false;
      copyText.focus();
      copyText.select();
      copyStatus.textContent = 'Copy the selected text into your email.';
    }
  });

  validateTime();
  form.hidden = false;
})();
