# Design Guidelines: Multi-Level Lottery Management System

## Design Approach
**Selected System**: Ant Design-inspired approach - optimal for data-heavy administrative applications with complex hierarchies and Thai language support.

**Justification**: This system requires extensive data tables, forms, multi-level user management, and real-time updates. Ant Design's structured approach excels at information-dense interfaces while maintaining clarity and professionalism suitable for financial transactions.

## Typography
- **Primary Font**: Prompt (Thai-optimized Google Font) - excellent readability for Thai characters
- **Sizes**: 
  - Headings: text-2xl (24px), text-xl (20px)
  - Body: text-base (16px)
  - Labels/Meta: text-sm (14px)
  - Tables: text-sm (14px)
- **Weights**: Regular (400) for body, Medium (500) for labels, Semibold (600) for headings

## Layout System
**Spacing Units**: Tailwind units of 3, 4, 6, 8, 12
- Component padding: p-4, p-6
- Section gaps: gap-6, gap-8
- Page margins: mx-6, mx-8
- Card spacing: p-6

**Grid Structure**: 
- Sidebar: w-64 (256px) fixed
- Main content: flex-1 with max-w-7xl
- Forms: max-w-2xl for optimal input width

## Core Components

### Navigation
- **Fixed Sidebar** (left): Role-based menu with icons, hierarchical structure showing current user level badge
- **Top Bar**: User profile dropdown, notifications bell, logout, current lottery session indicator

### Data Display
- **Tables**: Zebra striping, hover states, sortable headers, pagination footer, row actions (edit/delete icons)
- **Cards**: Elevated with shadow-md, rounded-lg corners, header with icon + title
- **Stats Dashboard**: Grid of metric cards (4-column on desktop, 2 on tablet, 1 on mobile) showing key numbers (เธขเธญเธ”เนเธ—เธ, เธเธณเนเธฃ/เธเธฒเธ”เธ—เธธเธ)

### Forms
- **Input Fields**: Full-width labels above inputs, helper text below, error states with red border
- **Lottery Betting Interface**: Tabbed sections for different bet types (2เธ•เธฑเธงเธเธ, 3เธ•เธฑเธงเนเธ•เนเธ”, etc.), number pad for quick entry, running total display
- **Member Management**: Multi-step form with progress indicator, collapsible sections for settings (เน€เธฃเธ—เธเนเธฒเธข, เธเนเธฒเธเธญเธก, %เธซเธธเนเธ)

### Modals & Overlays
- **Confirmation Dialogs**: For delete/critical actions with clear "เธขเธทเธเธขเธฑเธ/เธขเธเน€เธฅเธดเธ" buttons
- **Quick View Panels**: Slide-in from right for viewing bet details, lottery results
- **Announcement Modal**: Full-screen overlay for admin announcements with image support

### Buttons
- **Primary**: Solid background for main actions (เธเธฑเธเธ—เธถเธ, เธขเธทเธเธขเธฑเธ)
- **Secondary**: Outlined for less emphasis (เธขเธเน€เธฅเธดเธ, เธขเนเธญเธเธเธฅเธฑเธ)
- **Danger**: For delete operations (เธฅเธเธเธดเธฅ, เธฅเธเธชเธกเธฒเธเธดเธ)
- **Icon Buttons**: For table actions, notifications

## Page-Specific Elements

### Admin Dashboard
- 4-column metrics grid (total members, active lotteries, today's bets, profit/loss)
- Recent activity timeline
- Quick actions panel

### Member Betting Interface
- Lottery selector dropdown with countdown timer
- Number input grid with visual feedback
- Bet slip sidebar showing current selections
- Note/memo field for tracking (เธซเธกเธฒเธขเน€เธซเธ•เธธ)

### Reports Page
- Date range picker prominent at top
- Export buttons (CSV, PDF)
- Hierarchical view toggle (show/hide sub-members)
- Filterable, sortable data tables

### Risk Management
- Lottery selection with live status indicators
- Number blocking interface with visual grid
- Bet limit sliders per category

## Accessibility
- Thai language throughout
- Clear focus indicators on all interactive elements
- Consistent form validation with inline error messages
- Keyboard navigation for number entry
- Screen reader labels in Thai

## Images
**No hero images** - This is a functional admin system. Use icons from Heroicons or Ant Design Icons throughout for:
- Menu items (users, lottery ball, chart, settings)
- Bet type indicators
- Status icons (success/warning/error)
- Action buttons in tables

**Visual Elements**:
- User avatars (generated or uploaded)
- Lottery brand logos in selection dropdown
- Optional: Announcement images (admin uploaded)

## Key Design Principles
1. **Clarity Over Decoration**: Every pixel serves a functional purpose
2. **Hierarchical Information**: Clear visual weight for different user levels and data importance
3. **Rapid Data Entry**: Optimize betting interface for speed and accuracy
4. **Trust & Reliability**: Professional appearance suitable for financial transactions
5. **Role-Appropriate Views**: Different dashboards/permissions per user level clearly indicated

