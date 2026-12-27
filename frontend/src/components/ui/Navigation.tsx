import React, { useRef } from 'react';
import { ChevronRight, Languages } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { useLanguage } from '../../i18n';
import { cn } from './cn';

/**
 * Distinctive clinical dental tooth emblem for MediCare DCMS navigation headers.
 */
export function DentalMarkIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={cn('w-5 h-5', className)}
    >
      <path
        d="M7.5 3.75C5.2 3.75 3.75 5.65 3.75 8.15C3.75 11.15 5.3 13.7 6.35 17.55C6.8 19.25 7.45 20.5 8.5 20.5C9.55 20.5 10.15 18.65 10.8 16.5C11.15 15.4 11.55 15 12 15C12.45 15 12.85 15.4 13.2 16.5C13.85 18.65 14.45 20.5 15.5 20.5C16.55 20.5 17.2 19.25 17.65 17.55C18.7 13.7 20.25 11.15 20.25 8.15C20.25 5.65 18.8 3.75 16.5 3.75C14.85 3.75 13.45 4.6 12 4.6C10.55 4.6 9.15 3.75 7.5 3.75Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M9.5 8.5C10.2 9.1 11.05 9.4 12 9.4C12.95 9.4 13.8 9.1 14.5 8.5"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

export interface SidebarBrandProps {
  title?: string;
  subtitle?: string;
  compact?: boolean;
  className?: string;
}

export function SidebarBrand({
  title,
  subtitle,
  compact = false,
  className
}: SidebarBrandProps) {
  const { t } = useLanguage();
  const resolvedTitle = title ?? t('app.name');
  const resolvedSubtitle = subtitle !== undefined ? subtitle : t('app.subtitle');

  return (
    <div className={cn('flex items-center gap-3 min-w-0', className)}>
      <div
        className={cn(
          'rounded-[10px] bg-clinical-600 text-white flex items-center justify-center shrink-0 ring-1 ring-clinical-500/40 shadow-xs',
          compact ? 'w-8 h-8' : 'w-9 h-9'
        )}
      >
        <DentalMarkIcon className={compact ? 'w-4 h-4' : 'w-5 h-5'} />
      </div>
      <div className="min-w-0">
        <div className="font-bold text-sm tracking-tight text-white truncate leading-tight">
          {resolvedTitle}
        </div>
        {resolvedSubtitle && (
          <div className="text-[11px] text-porcelain-300/80 truncate leading-tight mt-0.5">
            {resolvedSubtitle}
          </div>
        )}
      </div>
    </div>
  );
}

export interface LanguageSwitcherProps {
  variant?: 'rail' | 'compact' | 'surface';
  className?: string;
}

/**
 * Reusable bilingual EN/AR language switcher connected directly to LanguageContext
 * and ASP.NET Core RequestLocalization culture cookie.
 */
export function LanguageSwitcher({ variant = 'rail', className }: LanguageSwitcherProps) {
  const { lang, toggleLanguage, t } = useLanguage();
  const isAr = lang === 'ar';

  if (variant === 'compact') {
    return (
      <button
        type="button"
        onClick={toggleLanguage}
        aria-label={t('language.ariaLabel')}
        data-testid="language-switcher-mobile"
        className={cn(
          'inline-flex items-center justify-center gap-1.5 min-h-9 px-2.5 rounded-[10px] text-xs font-semibold',
          'bg-cypress-800 hover:bg-cypress-700 text-porcelain-100 border border-cypress-700 transition-colors cursor-pointer shrink-0',
          className
        )}
      >
        <Languages className="w-3.5 h-3.5 text-clinical-200 shrink-0" aria-hidden="true" />
        <span>{isAr ? t('language.switchToEnglish') : t('language.switchToArabic')}</span>
      </button>
    );
  }

  if (variant === 'surface') {
    return (
      <button
        type="button"
        onClick={toggleLanguage}
        aria-label={t('language.ariaLabel')}
        data-testid="language-switcher-surface"
        className={cn(
          'inline-flex items-center justify-center gap-2 min-h-9 px-3.5 py-2 rounded-[10px] text-xs font-semibold',
          'bg-cypress-900 hover:bg-cypress-800 text-white border border-cypress-900 shadow-xs transition-colors cursor-pointer shrink-0',
          className
        )}
      >
        <Languages className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>{isAr ? t('language.switchToEnglishFull') : t('language.switchToArabicFull')}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggleLanguage}
      aria-label={t('language.ariaLabel')}
      data-testid="language-switcher-rail"
      className={cn(
        'w-full min-h-9 flex items-center justify-between gap-2 px-3 py-1.5 rounded-[10px] text-xs font-semibold',
        'bg-cypress-800/90 hover:bg-cypress-700 text-porcelain-100 border border-cypress-700/80 transition-colors cursor-pointer',
        className
      )}
    >
      <span className="inline-flex items-center gap-2 min-w-0">
        <Languages className="w-3.5 h-3.5 text-clinical-200 shrink-0" aria-hidden="true" />
        <span className="truncate">
          {isAr ? t('language.switchToEnglishFull') : t('language.switchToArabicFull')}
        </span>
      </span>
      <span
        dir="ltr"
        className="px-1.5 py-0.5 rounded bg-cypress-950/70 text-[11px] font-mono font-bold text-clinical-200 shrink-0 leading-none"
      >
        {isAr ? 'EN' : 'AR'}
      </span>
    </button>
  );
}

export interface SidebarNavItemProps {
  to: string;
  label: string;
  icon: React.ReactNode;
  end?: boolean;
  badge?: string | number;
  onClick?: () => void;
}

export function SidebarNavItem({
  to,
  label,
  icon,
  end,
  badge,
  onClick
}: SidebarNavItemProps) {
  return (
    <NavLink
      to={to}
      end={end}
      onClick={onClick}
      className={({ isActive }) =>
        cn(
          'group relative flex items-center gap-3 px-3 py-2.5 min-h-10 rounded-[10px] text-sm font-medium transition-colors duration-150',
          isActive
            ? 'bg-clinical-600 text-white shadow-xs'
            : 'text-porcelain-200/85 hover:bg-cypress-800 hover:text-white'
        )
      }
    >
      {({ isActive }) => (
        <>
          <span
            className={cn(
              'shrink-0 inline-flex items-center transition-colors',
              isActive ? 'text-white' : 'text-porcelain-300/75 group-hover:text-clinical-200'
            )}
          >
            {icon}
          </span>
          <span className="truncate flex-1">{label}</span>
          {badge !== undefined && (
            <span
              className={cn(
                'px-1.5 py-0.5 rounded-full text-[11px] font-bold dcms-tabular shrink-0 leading-none',
                isActive
                  ? 'bg-white/20 text-white'
                  : 'bg-cypress-800 text-clinical-200 border border-cypress-700'
              )}
            >
              {badge}
            </span>
          )}
        </>
      )}
    </NavLink>
  );
}

export interface TopContextBarProps extends React.HTMLAttributes<HTMLDivElement> {
  start?: React.ReactNode;
  end?: React.ReactNode;
}

export function TopContextBar({ start, end, className, ...props }: TopContextBarProps) {
  return (
    <div
      className={cn(
        'min-h-14 bg-white border-b border-porcelain-200 px-4 sm:px-6 flex flex-wrap items-center justify-between gap-3',
        className
      )}
      {...props}
    >
      <div className="min-w-0 flex items-center gap-3">{start}</div>
      {end && <div className="flex items-center gap-2 shrink-0">{end}</div>}
    </div>
  );
}

export interface BreadcrumbItem {
  label: string;
  to?: string;
  onClick?: () => void;
}

export function Breadcrumb({
  items,
  className
}: {
  items: BreadcrumbItem[];
  className?: string;
}) {
  const { t } = useLanguage();
  return (
    <nav aria-label={t('breadcrumb.ariaLabel')} className={cn('flex items-center flex-wrap gap-1.5 text-xs', className)}>
      {items.map((item, idx) => {
        const isLast = idx === items.length - 1;
        return (
          <React.Fragment key={`${item.label}-${idx}`}>
            {idx > 0 && (
              <ChevronRight
                aria-hidden="true"
                className="w-3.5 h-3.5 text-ink-400 shrink-0 rtl:rotate-180"
              />
            )}
            {isLast ? (
              <span aria-current="page" className="font-semibold text-ink-900">
                {item.label}
              </span>
            ) : item.to ? (
              <NavLink
                to={item.to}
                className="text-ink-500 hover:text-clinical-700 transition-colors font-medium"
              >
                {item.label}
              </NavLink>
            ) : (
              <button
                type="button"
                onClick={item.onClick}
                className="text-ink-500 hover:text-clinical-700 transition-colors font-medium cursor-pointer"
              >
                {item.label}
              </button>
            )}
          </React.Fragment>
        );
      })}
    </nav>
  );
}

export interface TabOption<T extends string = string> {
  id: T;
  label: string;
  icon?: React.ReactNode;
  count?: number;
}

export interface TabBarProps<T extends string = string> {
  tabs: TabOption<T>[];
  activeId: T;
  onChange: (id: T) => void;
  ariaLabel?: string;
  ariaControlsPrefix?: string;
  className?: string;
}

export function TabBar<T extends string = string>({
  tabs,
  activeId,
  onChange,
  ariaLabel,
  ariaControlsPrefix,
  className
}: TabBarProps<T>) {
  const { t, isRtl } = useLanguage();
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const focusTabAt = (nextIndex: number) => {
    const nextTab = tabs[nextIndex];
    if (!nextTab) return;
    onChange(nextTab.id);
    tabRefs.current[nextIndex]?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    if (tabs.length === 0) return;
    const nextKey = isRtl ? 'ArrowLeft' : 'ArrowRight';
    const prevKey = isRtl ? 'ArrowRight' : 'ArrowLeft';

    if (e.key === nextKey) {
      e.preventDefault();
      focusTabAt((currentIndex + 1) % tabs.length);
    } else if (e.key === prevKey) {
      e.preventDefault();
      focusTabAt((currentIndex - 1 + tabs.length) % tabs.length);
    } else if (e.key === 'Home') {
      e.preventDefault();
      focusTabAt(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      focusTabAt(tabs.length - 1);
    }
  };

  return (
    <div
      role="tablist"
      aria-label={ariaLabel ?? t('tabs.defaultAriaLabel')}
      className={cn(
        'flex items-center gap-1 overflow-x-auto border-b border-porcelain-200 pb-px',
        className
      )}
    >
      {tabs.map((tab, idx) => {
        const selected = tab.id === activeId;
        return (
          <button
            key={tab.id}
            ref={(el) => {
              tabRefs.current[idx] = el;
            }}
            id={ariaControlsPrefix ? `${ariaControlsPrefix}-tab-${tab.id}` : undefined}
            type="button"
            role="tab"
            tabIndex={selected ? 0 : -1}
            aria-selected={selected}
            aria-controls={ariaControlsPrefix ? `${ariaControlsPrefix}-panel-${tab.id}` : undefined}
            onClick={() => onChange(tab.id)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            className={cn(
              'relative inline-flex items-center gap-1.5 px-3 py-2.5 min-h-10 text-[13px] font-semibold whitespace-nowrap transition-colors cursor-pointer rounded-t-[9px]',
              selected
                ? 'text-clinical-700 bg-clinical-50/70 after:content-[""] after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-clinical-600'
                : 'text-ink-500 hover:text-ink-900 hover:bg-porcelain-100/70'
            )}
          >
            {tab.icon && <span className="shrink-0 inline-flex items-center">{tab.icon}</span>}
            <span>{tab.label}</span>
            {tab.count !== undefined && (
              <span
                className={cn(
                  'px-1.5 py-0.5 rounded-full text-[11px] font-bold dcms-tabular leading-none',
                  selected
                    ? 'bg-clinical-100 text-clinical-800'
                    : 'bg-porcelain-100 text-ink-500'
                )}
              >
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export interface SegmentedOption<T extends string = string> {
  id: T;
  label: string;
}

export interface SegmentedControlProps<T extends string = string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  tone?: 'clinical' | 'cypress';
  size?: 'xs' | 'sm';
  className?: string;
}

export function SegmentedControl<T extends string = string>({
  options,
  value,
  onChange,
  ariaLabel,
  tone = 'cypress',
  size = 'sm',
  className
}: SegmentedControlProps<T>) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn(
        'inline-flex rounded-[9px] bg-porcelain-100 p-0.5 border border-porcelain-200',
        className
      )}
    >
      {options.map((opt) => {
        const active = opt.id === value;
        return (
          <button
            key={opt.id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(opt.id)}
            className={cn(
              'rounded-[7px] font-semibold transition-colors cursor-pointer whitespace-nowrap',
              size === 'xs'
                ? 'px-2.5 py-1 max-md:min-h-8 text-xs'
                : 'px-3 py-1.5 max-md:min-h-9 text-xs',
              active
                ? tone === 'clinical'
                  ? 'bg-clinical-600 text-white shadow-xs'
                  : 'bg-cypress-900 text-white shadow-xs'
                : 'text-ink-700 hover:text-ink-950'
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
