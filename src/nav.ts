import {
  Building2Icon,
  CalendarDaysIcon,
  FolderKanbanIcon,
  FunnelIcon,
  LayoutDashboardIcon,
  ReceiptTextIcon,
  TargetIcon,
  TrendingUpIcon,
  TriangleAlertIcon,
  UsersIcon,
  WalletIcon,
  type LucideIcon,
} from 'lucide-react'

export interface NavItem {
  title: string
  url: string
  icon: LucideIcon
  description: string
}
export interface NavGroup {
  label: string
  items: NavItem[]
}

/** Pages in scope (docs/APP-CONTEXT.md §2). Drives the sidebar, the router and the breadcrumb. */
export const navGroups: NavGroup[] = [
  {
    label: 'Overview',
    items: [
      {
        title: 'Dashboard',
        url: '/dashboard',
        icon: LayoutDashboardIcon,
        description: 'Target, actual, forecast and gap for the year, with trends and rankings.',
      },
    ],
  },
  {
    label: 'Revenue',
    items: [
      {
        title: 'Projects',
        url: '/projects',
        icon: FolderKanbanIcon,
        description: 'Delivery projects with customer, PM, Sr. manager, dates and pricing roles.',
      },
      {
        title: 'Pipeline',
        url: '/pipeline',
        icon: FunnelIcon,
        description: 'Opportunities by stage, win probability and weighted value.',
      },
      {
        title: 'Projections',
        url: '/projections',
        icon: TrendingUpIcon,
        description: 'Projected revenue per project and month, calculated from roles or overridden.',
      },
      {
        title: 'Actuals',
        url: '/actuals',
        icon: ReceiptTextIcon,
        description: 'Monthly actual revenue and GP% entered by Finance, and month close.',
      },
    ],
  },
  {
    label: 'Delivery',
    items: [
      {
        title: 'Work at risk',
        url: '/work-at-risk',
        icon: TriangleAlertIcon,
        description: 'Projects delivering without a valid PO or contract, with urgency.',
      },
      {
        title: 'Expenses',
        url: '/expenses',
        icon: WalletIcon,
        description: 'Re-invoiced project expenses, their invoicing status and attachments.',
      },
    ],
  },
  {
    label: 'Admin',
    items: [
      {
        title: 'Customers',
        url: '/admin/customers',
        icon: Building2Icon,
        description: 'Customers and the account groups used in reports.',
      },
      {
        title: 'People',
        url: '/admin/people',
        icon: UsersIcon,
        description: 'Profiles of users, PMs and Sr. managers.',
      },
      {
        title: 'Billing calendar',
        url: '/admin/calendar',
        icon: CalendarDaysIcon,
        description: 'Finance billing periods and deadlines per month.',
      },
      {
        title: 'Targets',
        url: '/admin/targets',
        icon: TargetIcon,
        description: 'Yearly revenue targets for the practice.',
      },
    ],
  },
]

export const navItems = navGroups.flatMap((group) => group.items.map((item) => ({ ...item, group: group.label })))
