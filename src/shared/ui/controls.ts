export function switchControl(id: string, checked: boolean, label: string, onChange: (v: boolean) => void): HTMLElement {
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.id = id;
  input.setAttribute('role', 'switch');
  input.setAttribute('aria-label', label);
  input.checked = checked;
  input.addEventListener('change', () => onChange(input.checked));

  const track = document.createElement('span');
  track.className = 'sv-switch__track';

  const wrap = document.createElement('span');
  wrap.className = 'sv-switch';
  wrap.append(input, track);
  return wrap;
}
