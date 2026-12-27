import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useLanguage } from '../../i18n';
import { Button } from './Button';
import { cn } from './cn';

export interface DataTableContainerProps extends React.HTMLAttributes<HTMLDivElement> {
  toolbar?: React.ReactNode;
  footer?: React.ReactNode;
}

export function DataTableContainer({
  toolbar,
  footer,
  className,
  children,
  ...props
}: DataTableContainerProps) {
  return (
    <div
      className={cn(
        'bg-white border border-porcelain-200 rounded-[14px] shadow-[var(--shadow-surface)] overflow-hidden',
        className
      )}
      {...props}
    >
      {toolbar && (
        <div className="px-3 sm:px-4 py-3 border-b border-porcelain-200 bg-porcelain-50/50 flex flex-col items-stretch sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2.5 sm:gap-3">
          {toolbar}
        </div>
      )}
      <div className="overflow-x-auto [overscroll-behavior-x:contain]">{children}</div>
      {footer && (
        <div className="px-3 sm:px-4 py-3 border-t border-porcelain-200 bg-porcelain-50/40">
          {footer}
        </div>
      )}
    </div>
  );
}

export function Table({
  className,
  ...props
}: React.TableHTMLAttributes<HTMLTableElement>) {
  return (
    <table
      className={cn('w-full border-collapse text-sm text-ink-900', className)}
      {...props}
    />
  );
}

export function TableHead({
  className,
  ...props
}: React.HTMLAttributes<HTMLTableSectionElement>) {
  return (
    <thead
      className={cn(
        'bg-porcelain-50 border-b border-porcelain-200 text-xs font-semibold text-ink-500 ltr:uppercase ltr:tracking-[0.04em]',
        className
      )}
      {...props}
    />
  );
}

export interface TableHeaderCellProps
  extends Omit<React.ThHTMLAttributes<HTMLTableCellElement>, 'align'> {
  align?: 'start' | 'center' | 'end';
}

export function TableHeaderCell({
  align = 'start',
  className,
  ...props
}: TableHeaderCellProps) {
  return (
    <th
      scope="col"
      className={cn(
        'px-3 lg:px-4 py-3 font-semibold whitespace-nowrap',
        align === 'start' && 'text-start',
        align === 'center' && 'text-center',
        align === 'end' && 'text-end',
        className
      )}
      {...props}
    />
  );
}

export function TableBody({
  className,
  ...props
}: React.HTMLAttributes<HTMLTableSectionElement>) {
  return <tbody className={cn('divide-y divide-porcelain-200/80', className)} {...props} />;
}

export interface TableRowProps extends React.HTMLAttributes<HTMLTableRowElement> {
  interactive?: boolean;
  selected?: boolean;
}

export function TableRow({
  interactive = true,
  selected = false,
  className,
  ...props
}: TableRowProps) {
  return (
    <tr
      className={cn(
        'transition-colors duration-100',
        interactive && 'hover:bg-porcelain-50/80',
        selected && 'bg-clinical-50/70',
        className
      )}
      {...props}
    />
  );
}

export interface TableCellProps
  extends Omit<React.TdHTMLAttributes<HTMLTableCellElement>, 'align'> {
  align?: 'start' | 'center' | 'end';
  numeric?: boolean;
  muted?: boolean;
}

export function TableCell({
  align = 'start',
  numeric = false,
  muted = false,
  className,
  ...props
}: TableCellProps) {
  return (
    <td
      className={cn(
        'px-3 lg:px-4 py-3 align-middle',
        align === 'start' && 'text-start',
        align === 'center' && 'text-center',
        align === 'end' && 'text-end',
        numeric && 'dcms-tabular font-medium',
        muted && 'text-ink-500',
        className
      )}
      {...props}
    />
  );
}

export function TableEmptyRow({
  colSpan,
  message,
  action
}: {
  colSpan: number;
  message?: string;
  action?: React.ReactNode;
}) {
  const { t } = useLanguage();
  return (
    <tr>
      <td colSpan={colSpan} className="px-4 py-10 text-center text-sm text-ink-500">
        <div className="space-y-2.5">
          <p>{message ?? t('common.noRecords')}</p>
          {action && <div className="flex justify-center">{action}</div>}
        </div>
      </td>
    </tr>
  );
}

export function TableLoadingRow({
  colSpan,
  rows = 4
}: {
  colSpan: number;
  rows?: number;
}) {
  return (
    <>
      {Array.from({ length: rows }).map((_, rowIndex) => (
        <tr key={rowIndex} aria-hidden="true">
          <td colSpan={colSpan} className="px-4 py-3.5">
            <div className="h-4 rounded-md bg-porcelain-100 animate-pulse w-full" />
          </td>
        </tr>
      ))}
    </>
  );
}

export interface PaginationBarProps {
  pageNumber: number;
  totalPages: number;
  totalCount: number;
  pageSize: number;
  onPageChange: (nextPage: number) => void;
  previousLabel?: string;
  nextLabel?: string;
  summaryText?: string;
  className?: string;
}

export function PaginationBar({
  pageNumber,
  totalPages,
  totalCount,
  pageSize,
  onPageChange,
  previousLabel,
  nextLabel,
  summaryText,
  className
}: PaginationBarProps) {
  const { t, formatNumber } = useLanguage();
  const safeTotalPages = Math.max(1, totalPages);
  const start = totalCount === 0 ? 0 : (pageNumber - 1) * pageSize + 1;
  const end = Math.min(totalCount, pageNumber * pageSize);

  const resolvedSummary =
    summaryText ??
    (totalCount === 0
      ? t('common.paginationEmpty')
      : t('common.paginationSummary', {
          start: formatNumber(start),
          end: formatNumber(end),
          total: formatNumber(totalCount),
          page: formatNumber(pageNumber),
          totalPages: formatNumber(safeTotalPages)
        }));

  return (
    <div
      className={cn(
        'flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 text-xs text-ink-500',
        className
      )}
    >
      <div className="dcms-tabular">{resolvedSummary}</div>
      <div className="flex items-center justify-between sm:justify-end gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={pageNumber <= 1}
          onClick={() => onPageChange(pageNumber - 1)}
          leftIcon={<ChevronLeft className="w-3.5 h-3.5 rtl:rotate-180" />}
        >
          {previousLabel ?? t('common.previous')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={pageNumber >= safeTotalPages}
          onClick={() => onPageChange(pageNumber + 1)}
          rightIcon={<ChevronRight className="w-3.5 h-3.5 rtl:rotate-180" />}
        >
          {nextLabel ?? t('common.next')}
        </Button>
      </div>
    </div>
  );
}
