import React from 'react';
import { ChevronRight } from 'lucide-react';
import { NavLink } from 'react-router-dom';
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
  title = 'MediCare DCMS',
  subtitle = 'Dental Clinic Suite',
  compact = false,
  className
}: SidebarBrandProps) {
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
          {title}
        </div>
        {subtitle && (
          <div className="text-[11px] text-porcelain-300/80 truncate leading-tight mt-0.5">
            {subtitle}
          </div>
        )}
      </div>
    </div>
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
                'px-1.5 py-0.5 rounded-full text-[10px] font-bold dcms-tabular shrink-0',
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
  return (
    <nav aria-label="Breadcrumb" className={cn('flex items-center flex-wrap gap-1.5 text-xs', className)}>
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
  className?: string;
}

export function TabBar<T extends string = string>({
  tabs,
  activeId,
  onChange,
  ariaLabel = 'Section tabs',
  className
}: TabBarProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        'flex items-center gap-1 overflow-x-auto border-b border-porcelain-200 pb-px',
        className
      )}
    >
      {tabs.map((tab) => {
        const selected = tab.id === activeId;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(tab.id)}
            className={cn(
              'relative inline-flex items-center gap-2 px-3.5 py-2.5 min-h-10 text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer rounded-t-[9px]',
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
