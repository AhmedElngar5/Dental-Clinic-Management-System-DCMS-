// MediCare DCMS — "Ceramic & Deep Cypress" Reusable UI Design System Barrel Export

export { cn } from './cn';

export { Button, IconButton } from './Button';
export type { ButtonProps, ButtonVariant, ButtonSize, IconButtonProps } from './Button';

export {
  FormField,
  FormFieldContext,
  Input,
  PasswordInput,
  Select,
  Textarea,
  Checkbox,
  SearchInput
} from './FormControls';
export type {
  FormFieldProps,
  InputProps,
  PasswordInputProps,
  SelectProps,
  TextareaProps,
  CheckboxProps,
  SearchInputProps
} from './FormControls';

export { AsyncPatientCombobox } from './AsyncPatientCombobox';
export type { AsyncPatientComboboxProps } from './AsyncPatientCombobox';

export {
  Badge,
  CodePill,
  ToothBadge,
  AppointmentStatusBadge,
  InvoiceStatusBadge
} from './Badge';
export type { BadgeProps, BadgeVariant, BadgeSize, CodePillProps, ToothBadgeProps } from './Badge';

export { Alert, MedicalSafetyBanner } from './Alert';
export type { AlertProps, AlertVariant, MedicalSafetyBannerProps } from './Alert';

export {
  DataTableContainer,
  Table,
  TableHead,
  TableHeaderCell,
  TableBody,
  TableRow,
  TableCell,
  TableEmptyRow,
  TableLoadingRow,
  PaginationBar
} from './Table';
export type {
  DataTableContainerProps,
  TableHeaderCellProps,
  TableRowProps,
  TableCellProps,
  PaginationBarProps
} from './Table';

export { Modal, ConfirmDialog, ConfirmReasonModal } from './Modal';
export type {
  ModalProps,
  ModalSize,
  ConfirmDialogProps,
  ConfirmReasonModalProps
} from './Modal';

export {
  DentalMarkIcon,
  SidebarBrand,
  LanguageSwitcher,
  SidebarNavItem,
  TopContextBar,
  Breadcrumb,
  TabBar,
  SegmentedControl
} from './Navigation';
export type {
  SidebarBrandProps,
  LanguageSwitcherProps,
  SidebarNavItemProps,
  TopContextBarProps,
  BreadcrumbItem,
  TabOption,
  TabBarProps,
  SegmentedOption,
  SegmentedControlProps
} from './Navigation';

export {
  Card,
  CardHeader,
  StatCard,
  PageHeader,
  EmptyState,
  LoadingState
} from './Card';
export type {
  CardProps,
  CardHeaderProps,
  StatCardProps,
  StatTone,
  PageHeaderProps,
  EmptyStateProps
} from './Card';

export {
  COLORS,
  ODONTOGRAM_SVG,
  getContrastTextColor,
  TYPOGRAPHY,
  SPACING,
  LAYOUT,
  BREAKPOINTS
} from '../../design-system/tokens';
