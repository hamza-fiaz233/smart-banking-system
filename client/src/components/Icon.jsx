const P = {
  home: 'M3 11l9-8 9 8M5 10v10h14V10M10 20v-6h4v6',
  wallet: 'M3 7a2 2 0 012-2h13v4M3 7v11a2 2 0 002 2h15V9H5a2 2 0 01-2-2zM16 14h2',
  swap: 'M7 4L3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  target: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 16a4 4 0 100-8 4 4 0 000 8zM12 12h.01',
  card: 'M3 6h18v12H3zM3 10h18M7 15h3',
  users: 'M16 20v-1a4 4 0 00-4-4H7a4 4 0 00-4 4v1M9.500 11a3.500 3.500 0 100-7 3.500 3.500 0 000 7zM21 20v-1a4 4 0 00-3-3.870M16 4.130a3.500 3.500 0 010 6.740',
  user: 'M20 21v-1a5 5 0 00-5-5H9a5 5 0 00-5 5v1M12 11a4 4 0 100-8 4 4 0 000 8z',
  loan: 'M4 20h16M6 20V9l6-5 6 5v11M10 20v-5h4v5',
  moon: 'M20 14.500A8 8 0 019.500 4 8 8 0 1020 14.500z',
  shield: 'M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6zM12 8v4M12 16h.01',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  star: 'M12 3l2.800 5.700 6.200.9-4.500 4.400 1.100 6.200L12 17.200 6.400 20.200l1.100-6.200L3 9.600l6.200-.9z',
  key: 'M15 7a4 4 0 11-3.900 4.900L3 20v-3h3v-3h3l2.100-2.100A4 4 0 0115 7zM16.500 9h.01',
  search: 'M11 19a8 8 0 100-16 8 8 0 000 16zM21 21l-4.300-4.300',
  plus: 'M12 5v14M5 12h14',
  x: 'M6 6l12 12M18 6L6 18',
  check: 'M5 12.500l4.500 4.500L19 7.500',
  alert: 'M12 9v4M12 17h.01M10.300 3.900L1.800 18a2 2 0 001.700 3h17a2 2 0 001.700-3L13.700 3.900a2 2 0 00-3.400 0z',
  info: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 16v-4M12 8h.01',
  logout: 'M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9',
  menu: 'M3 6h18M3 12h18M3 18h18',
  print: 'M7 9V3h10v6M7 17H5a2 2 0 01-2-2v-4a2 2 0 012-2h14a2 2 0 012 2v4a2 2 0 01-2 2h-2M7 14h10v7H7z',
  trash: 'M4 7h16M10 11v6M14 11v6M5 7l1 13h12l1-13M9 7V4h6v3',
  building: 'M4 21V4h10v17M14 9h6v12M8 8h2M8 12h2M8 16h2M17 13h.01M17 17h.01M3 21h18',
  cash: 'M3 7h18v10H3zM12 14a2 2 0 100-4 2 2 0 000 4zM6 10h.01M18 14h.01',
  left: 'M15 6l-6 6 6 6',
  right: 'M9 6l6 6-6 6',
  refresh: 'M20 11a8 8 0 00-14.900-3M4 4v4h4M4 13a8 8 0 0014.900 3M20 20v-4h-4',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13.500 6.500l4 4',
  lock: 'M6 11h12v10H6zM8 11V8a4 4 0 018 0v3',
  bell: 'M6 8a6 6 0 1112 0c0 7 3 8 3 8H3s3-1 3-8M10.300 20a2 2 0 003.400 0',
};
export function Icon({ name, className = 'h-5 w-5' }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d={P[name] || P.info} />
    </svg>
  );
}

export function Logo({ light = false, size = 'text-xl' }) {
  return (
    <span className={`inline-flex items-center gap-2 font-display font-bold ${size} ${light ? 'text-white' : 'text-pine-800'}`}>
      <svg viewBox="0 0 32 32" className="h-7 w-7" aria-hidden="true">
        <rect width="32" height="32" rx="8" fill={light ? '#CDA444' : '#0B5644'} />
        <path d="M16 5l3 5.500 6-1-1 6 5.500 3-5.500 3 1 6-6-1L16 27l-3-5.500-6 1 1-6L2.500 13.500l5.500-3-1-6 6 1z" fill={light ? '#092F27' : '#CDA444'} transform="translate(0 1) scale(.94) translate(1 0)" />
      </svg>
      SmartBank
    </span>
  );
}
