import { useEffect, useState } from 'react';

let bankListPromise;

function bankLogoUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && ['api.vietqr.io', 'cdn.vietqr.io'].includes(url.hostname)
      && url.pathname.startsWith('/img/') ? url.href : null;
  } catch { return null; }
}

function BankLogo({ bank }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [bank.logo]);
  return bank.logo && !failed
    ? <img src={bank.logo} alt="" className="h-8 w-12 shrink-0 object-contain" loading="lazy" onError={() => setFailed(true)} />
    : <span className="material-symbols-outlined flex h-8 w-12 shrink-0 items-center justify-center text-on-surface-variant" aria-hidden="true">account_balance</span>;
}

function loadBanks() {
  if (!bankListPromise) {
    bankListPromise = fetch('https://api.vietqr.io/v2/banks', { signal: AbortSignal.timeout(7000) })
      .then((response) => {
        if (!response.ok) throw new Error('Bank list unavailable');
        return response.json();
      })
      .then((result) => (result.data || []).filter((bank) => bank.name && bank.code).map((bank) => ({
        code: bank.code,
        name: bank.name,
        displayName: bank.code === 'MB' ? 'MB Bank' : (bank.shortName || bank.code),
        logo: bankLogoUrl(bank.logo),
      })))
      .catch(() => []);
  }
  return bankListPromise;
}

function normalized(value) {
  return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

const featuredBanks = ['MB', 'VCB', 'ICB', 'BIDV', 'VBA', 'TCB', 'ACB', 'VPB'];

export function BankAccountFields({ value, onChange }) {
  const [banks, setBanks] = useState([]);
  const [open, setOpen] = useState(false);

  useEffect(() => { loadBanks().then(setBanks); }, []);

  const query = normalized(value.bankName);
  const suggestions = banks.filter((bank) =>
    normalized(`${bank.displayName} ${bank.name} ${bank.code}`).includes(query))
    .sort((a, b) => {
      const aRank = featuredBanks.indexOf(a.code);
      const bRank = featuredBanks.indexOf(b.code);
      return (aRank < 0 ? 99 : aRank) - (bRank < 0 ? 99 : bRank)
        || a.displayName.localeCompare(b.displayName, 'vi');
    }).slice(0, 12);
  const selectedBank = banks.find((bank) => normalized(bank.displayName) === query);

  return <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
    <div className="relative sm:col-span-3">
      <label htmlFor="refund-bank-name" className="block text-body-sm">Ngân hàng nhận tiền *</label>
      {selectedBank && <div className="pointer-events-none absolute left-2 top-[2.1rem] z-10"><BankLogo bank={selectedBank} /></div>}
      <input id="refund-bank-name" className={`input mt-1 w-full ${selectedBank ? 'pl-16' : ''}`} required minLength={2} maxLength={150}
        autoComplete="off" placeholder="Tìm theo tên hoặc mã ngân hàng, ví dụ Vietcombank"
        value={value.bankName || ''} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}
        onChange={(event) => { onChange({ ...value, bankName: event.target.value }); setOpen(true); }} />
      {open && suggestions.length > 0 && <div className="absolute z-20 mt-1 max-h-60 w-full overflow-y-auto rounded-lg border border-outline-variant bg-surface-container-lowest p-1 shadow-lg">
        {suggestions.map((bank) => <button key={bank.code} type="button" onMouseDown={(event) => event.preventDefault()}
          onClick={() => { onChange({ ...value, bankName: bank.displayName }); setOpen(false); }}
          className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-left hover:bg-surface-container-low">
          <BankLogo bank={bank} />
          <span><strong className="block text-body-sm">{bank.displayName}</strong><span className="text-label-sm text-on-surface-variant">{bank.name}</span></span>
        </button>)}
      </div>}
      <p className="mb-0 mt-1 text-label-sm text-on-surface-variant">Không thấy ngân hàng? Bạn có thể nhập tên đầy đủ.</p>
    </div>
    <label className="text-body-sm sm:col-span-1">Số tài khoản nhận tiền *
      <input className="input mt-1 w-full tabular-nums" required minLength={6} maxLength={25} inputMode="numeric"
        pattern="[0-9]{6,25}" autoComplete="off" placeholder="Chỉ nhập chữ số"
        value={value.accountNumber || ''} onChange={(event) => onChange({ ...value, accountNumber: event.target.value.replace(/\D/g, '') })} />
    </label>
    <label className="text-body-sm sm:col-span-2">Tên chủ tài khoản *
      <input className="input mt-1 w-full" required minLength={2} maxLength={150} autoComplete="name"
        placeholder="Nhập đúng tên hiển thị tại ngân hàng" value={value.accountHolder || ''}
        onChange={(event) => onChange({ ...value, accountHolder: event.target.value })} />
    </label>
  </div>;
}
