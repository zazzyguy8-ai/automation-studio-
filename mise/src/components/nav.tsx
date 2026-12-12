'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const GROUPS: { label: string; items: { href: string; label: string }[] }[] = [
  {
    label: 'Money',
    items: [
      { href: '/', label: 'Overview' },
      { href: '/menu', label: 'Menu margin' },
      { href: '/variance', label: 'Usage variance' },
      { href: '/prices', label: 'Price watch' },
    ],
  },
  {
    label: 'Compliance',
    items: [{ href: '/allergens', label: 'Allergens' }],
  },
  {
    label: 'Data',
    items: [{ href: '/inbox', label: 'Needs a person' }],
  },
  {
    label: 'Hand over',
    items: [
      { href: '/print/allergens', label: 'Allergen sheet' },
      { href: '/print/dishes', label: 'Costing sheets' },
    ],
  },
];

export function Nav() {
  const pathname = usePathname();
  return (
    <nav className="nav">
      <div className="nav-brand">
        <div className="mark">Mise</div>
        <div className="sub">What the food actually costs</div>
      </div>
      {GROUPS.map((group) => (
        <div className="nav-group" key={group.label}>
          <div className="nav-group-label">{group.label}</div>
          {group.items.map((item) => {
            const on = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
            return (
              <Link key={item.href} href={item.href} className={`nav-item${on ? ' on' : ''}`}>
                {item.label}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
