const icon = (d: string, fill = false) =>
  function Icon({ size = 22 }: { size?: number }) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill={fill ? 'currentColor' : 'none'}
        stroke={fill ? 'none' : 'currentColor'} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d={d} />
      </svg>
    );
  };

export const Play = icon('M7 4.5v15l12-7.5z', true);
export const Pause = icon('M6 5h4v14H6zM14 5h4v14h-4z', true);
export const Mic = icon('M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21');
export const Landscape = icon('M3 5.5h18v13H3zM3 16l5-5 4 4 3-3 6 5M16 9h.01');
export const Cross = icon('M6 6l12 12M18 6L6 18');
export const OnePage = icon('M6.5 3.5h11v17h-11zM9.5 8h5M9.5 11.5h5M9.5 15h3');
export const TwoPages = icon('M12 5.5C9.5 4 6 4 3 5v14c3-1 6.5-1 9 .5 2.5-1.5 6-1.5 9-.5V5c-3-1-6.5-1-9 .5zM12 5.5v14');
export const List = icon('M4 6h16M4 12h16M4 18h10');

export function Close({ onClick, label = 'Close' }: { onClick: () => void; label?: string }) {
  return <button className="close" onClick={onClick} aria-label={label}><Cross /></button>;
}
