import React, { useEffect, useRef } from 'react';
import {
  ArrowLeftRight,
  CalendarPlus,
  CalendarRange,
  Camera,
  ChevronDown,
  Film,
  Home,
  Images,
  LayoutDashboard,
  LogOut,
  MapPin,
  Moon,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Star,
  Sun,
  Users,
} from 'lucide-react';
import type { MemberId, MemberProfile } from '../types/domain';
import type { CozyTab } from '../utils/hashRoute';
import type { EditorState } from './EntityFormModal';
import { MemberAvatar } from './MemberAvatar';

export type OpenHeaderMenu = 'add' | 'account' | null;

interface AppSidebarProps {
  tab: CozyTab;
  profiles: Record<MemberId, MemberProfile>;
  currentMember: MemberProfile;
  otherMemberId: MemberId;
  theme: 'light' | 'dark';
  collapsed: boolean;
  isLocalDemo: boolean;
  missingMyReviewCount: number;
  openHeaderMenu: OpenHeaderMenu;
  onOpenHeaderMenuChange: React.Dispatch<React.SetStateAction<OpenHeaderMenu>>;
  quickAddTriggerRef: React.RefObject<HTMLButtonElement | null>;
  onNavigate: (next: CozyTab) => void;
  onOpenEditor: (editor: EditorState) => void;
  onOpenGlobalSearch: () => void;
  onOpenAppearance: () => void;
  onToggleTheme: () => void;
  onToggleCollapsed: () => void;
  onSwitchMember: (id: MemberId) => void;
  onLogout: () => Promise<void>;
}

const PRIMARY_NAV: Array<{
  id: CozyTab;
  label: string;
  Icon: React.FC<{ size?: number; 'aria-hidden'?: boolean }>;
}> = [
  { id: 'home', label: 'Home', Icon: Home },
  { id: 'timeline', label: 'Timeline', Icon: CalendarRange },
  { id: 'photos', label: 'Photos', Icon: Images },
  { id: 'places', label: 'Places', Icon: MapPin },
  { id: 'movies', label: 'Movies', Icon: Film },
  { id: 'reviews', label: 'Reviews', Icon: Star },
];

export const AppSidebar: React.FC<AppSidebarProps> = ({
  tab,
  profiles,
  currentMember,
  otherMemberId,
  theme,
  collapsed,
  isLocalDemo,
  missingMyReviewCount,
  openHeaderMenu,
  onOpenHeaderMenuChange,
  quickAddTriggerRef,
  onNavigate,
  onOpenEditor,
  onOpenGlobalSearch,
  onOpenAppearance,
  onToggleTheme,
  onToggleCollapsed,
  onSwitchMember,
  onLogout,
}) => {
  const desktopQuickAddWrapRef = useRef<HTMLDivElement | null>(null);
  const mobileQuickAddWrapRef = useRef<HTMLDivElement | null>(null);
  const quickAddMenuRef = useRef<HTMLDivElement | null>(null);
  const accountWrapRef = useRef<HTMLDivElement | null>(null);
  const accountTriggerRef = useRef<HTMLButtonElement | null>(null);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);

  const quickAddOpen = openHeaderMenu === 'add';
  const accountMenuOpen = openHeaderMenu === 'account';
  const coupleLabel = `${profiles.kari.name} & ${profiles.emi.name}`;

  useEffect(() => {
    if (!openHeaderMenu) return;

    const activeMenuRef = openHeaderMenu === 'add' ? quickAddMenuRef : accountMenuRef;

    const rafId = window.requestAnimationFrame(() => {
      const firstItem = activeMenuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]');
      firstItem?.focus();
    });

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (openHeaderMenu === 'add') {
        const insideDesktop = desktopQuickAddWrapRef.current?.contains(target);
        const insideMobile = mobileQuickAddWrapRef.current?.contains(target);
        if (!insideDesktop && !insideMobile) onOpenHeaderMenuChange(null);
      } else if (accountWrapRef.current && !accountWrapRef.current.contains(target)) {
        onOpenHeaderMenuChange(null);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      window.cancelAnimationFrame(rafId);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [openHeaderMenu, onOpenHeaderMenuChange]);

  const handleMenuKeyDown = (
    e: React.KeyboardEvent<HTMLDivElement>,
    menuRef: React.RefObject<HTMLDivElement | null>,
    triggerRef: React.RefObject<HTMLButtonElement | null>
  ) => {
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []
    );
    if (items.length === 0) return;

    const currentIdx = items.indexOf(document.activeElement as HTMLButtonElement);

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      items[(currentIdx + 1) % items.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      items[(currentIdx - 1 + items.length) % items.length]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      items[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      items[items.length - 1]?.focus();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onOpenHeaderMenuChange(null);
      triggerRef.current?.focus();
    } else if (e.key === 'Tab') {
      triggerRef.current?.focus();
      onOpenHeaderMenuChange(null);
    }
  };

  const openQuickEditor = (nextEditor: EditorState) => {
    quickAddTriggerRef.current?.focus();
    onOpenHeaderMenuChange(null);
    onOpenEditor(nextEditor);
  };

  const renderQuickAddMenu = (className: string) => (
    <div
      id="quick-add-menu"
      ref={quickAddMenuRef}
      className={className}
      role="menu"
      aria-label="Create new"
      onKeyDown={(e) => handleMenuKeyDown(e, quickAddMenuRef, quickAddTriggerRef)}
    >
      <button
        type="button"
        role="menuitem"
        tabIndex={-1}
        className="account-menu-item"
        onClick={() => openQuickEditor({ kind: 'outing' })}
      >
        <Camera size={14} aria-hidden="true" />
        Log memory
      </button>
      <button
        type="button"
        role="menuitem"
        tabIndex={-1}
        className="account-menu-item"
        onClick={() => openQuickEditor({ kind: 'review' })}
      >
        <Star size={14} aria-hidden="true" />
        Review
      </button>
      <button
        type="button"
        role="menuitem"
        tabIndex={-1}
        className="account-menu-item"
        onClick={() => openQuickEditor({ kind: 'event', defaultStatus: 'pending' })}
      >
        <CalendarPlus size={14} aria-hidden="true" />
        Plan / Idea
      </button>
      <button
        type="button"
        role="menuitem"
        tabIndex={-1}
        className="account-menu-item"
        onClick={() =>
          openQuickEditor({ kind: 'subject', defaultKind: 'place', lockKind: true })
        }
      >
        <MapPin size={14} aria-hidden="true" />
        Place
      </button>
      <button
        type="button"
        role="menuitem"
        tabIndex={-1}
        className="account-menu-item"
        onClick={() =>
          openQuickEditor({ kind: 'subject', defaultKind: 'movie', lockKind: true })
        }
      >
        <Film size={14} aria-hidden="true" />
        Movie / Show
      </button>
    </div>
  );

  return (
    <>
      {/* Desktop Left Sidebar (> 860px) */}
      <aside
        className={`cozy-sidebar ${collapsed ? 'is-collapsed' : ''}`}
        aria-label="Workspace sidebar"
      >
        <div className="sidebar-top">
          <button
            type="button"
            className="sidebar-brand"
            onClick={() => onNavigate('home')}
            aria-label="Go to Home"
            title={`${profiles.kari.name} + ${profiles.emi.name}`}
          >
            <img
              src="/logo-192.png"
              alt=""
              className="brand-logo"
              width={32}
              height={32}
            />
            {!collapsed && (
              <span className="sidebar-brand-text">
                <span>{profiles.kari.name}</span>
                <span className="brand-separator">+</span>
                <span>{profiles.emi.name}</span>
              </span>
            )}
          </button>

          <button
            type="button"
            className="sidebar-collapse-btn"
            onClick={onToggleCollapsed}
            title={collapsed ? 'Expand sidebar ([)' : 'Collapse sidebar ([)'}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!collapsed}
          >
            {collapsed ? (
              <PanelLeftOpen size={15} aria-hidden="true" />
            ) : (
              <PanelLeftClose size={15} aria-hidden="true" />
            )}
          </button>
        </div>

        {/* Quick Create + Command Search */}
        <div className="sidebar-actions">
          <div className="sidebar-add-wrap" ref={desktopQuickAddWrapRef}>
            <button
              ref={quickAddTriggerRef}
              type="button"
              className="sidebar-add-btn"
              aria-expanded={quickAddOpen}
              aria-haspopup="menu"
              aria-controls={quickAddOpen ? 'quick-add-menu' : undefined}
              aria-keyshortcuts="n"
              aria-label="Quick add"
              title="Add anything (N)"
              onClick={() =>
                onOpenHeaderMenuChange((prev) => (prev === 'add' ? null : 'add'))
              }
            >
              <Plus size={16} aria-hidden="true" />
              {!collapsed && (
                <>
                  <span className="flex-1 text-left">New entry</span>
                  <kbd className="sidebar-kbd" aria-hidden="true">
                    N
                  </kbd>
                </>
              )}
            </button>
            {quickAddOpen && renderQuickAddMenu('sidebar-popover-menu')}
          </div>

          <button
            type="button"
            className="sidebar-search-btn"
            title="Search everything (⌘/Ctrl + K)"
            aria-label="Search everything"
            onClick={() => {
              onOpenHeaderMenuChange(null);
              onOpenGlobalSearch();
            }}
          >
            <Search size={15} aria-hidden="true" />
            {!collapsed && (
              <>
                <span className="flex-1 text-left">Search...</span>
                <kbd className="sidebar-kbd sidebar-kbd-muted" aria-hidden="true">
                  ⌘K
                </kbd>
              </>
            )}
          </button>
        </div>

        {/* Primary Navigation */}
        <div className="sidebar-scroll">
          {!collapsed && <div className="sidebar-section-label">Explore</div>}
          <nav className="sidebar-nav" aria-label="Primary navigation">
            {PRIMARY_NAV.map(({ id, label, Icon }) => {
              const isActive = tab === id;
              const badge = id === 'reviews' && missingMyReviewCount > 0 ? missingMyReviewCount : 0;
              return (
                <button
                  key={id}
                  type="button"
                  className={`sidebar-nav-item ${isActive ? 'active' : ''}`}
                  aria-current={isActive ? 'page' : undefined}
                  title={collapsed ? label : undefined}
                  onClick={() => onNavigate(id)}
                >
                  <Icon size={17} aria-hidden={true} />
                  {!collapsed && <span className="sidebar-nav-label">{label}</span>}
                  {badge > 0 && (
                    <span
                      className={`sidebar-nav-badge ${collapsed ? 'is-dot' : ''}`}
                      title={`${badge} waiting for your review`}
                    >
                      {collapsed ? '' : badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="sidebar-divider" aria-hidden="true" />

          {!collapsed && <div className="sidebar-section-label">Our Space</div>}
          <nav className="sidebar-nav" aria-label="Space settings">
            <button
              type="button"
              className={`sidebar-nav-item ${tab === 'profiles' ? 'active' : ''}`}
              aria-current={tab === 'profiles' ? 'page' : undefined}
              title={collapsed ? coupleLabel : undefined}
              onClick={() => onNavigate('profiles')}
            >
              <Users size={17} aria-hidden="true" />
              {!collapsed && <span className="sidebar-nav-label">{coupleLabel}</span>}
            </button>

            <button
              type="button"
              className="sidebar-nav-item"
              title={collapsed ? 'Appearance' : undefined}
              onClick={() => {
                onOpenHeaderMenuChange(null);
                onOpenAppearance();
              }}
            >
              <Palette size={17} aria-hidden="true" />
              {!collapsed && <span className="sidebar-nav-label">Appearance</span>}
            </button>

            <button
              type="button"
              className={`sidebar-nav-item ${tab === 'manage' ? 'active' : ''}`}
              aria-current={tab === 'manage' ? 'page' : undefined}
              title={collapsed ? 'Manage' : undefined}
              onClick={() => onNavigate('manage')}
            >
              <LayoutDashboard size={17} aria-hidden="true" />
              {!collapsed && <span className="sidebar-nav-label">Manage</span>}
            </button>
          </nav>
        </div>

        {/* Footer: Active member + Theme toggle + Switch / Sign out */}
        <div className="sidebar-footer">
          <div className="sidebar-member-card">
            <button
              type="button"
              className="sidebar-member-main"
              onClick={() => onNavigate('profiles')}
              title={`Signed in as ${currentMember.name}`}
            >
              <MemberAvatar profile={currentMember} size="sm" ring />
              {!collapsed && (
                <span className="sidebar-member-info">
                  <strong>{currentMember.name}</strong>
                  <span>{isLocalDemo ? 'Local demo' : 'Signed in'}</span>
                </span>
              )}
            </button>

            {!collapsed && (
              <div className="sidebar-footer-actions">
                <button
                  type="button"
                  className="icon-btn"
                  title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                  aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                  onClick={onToggleTheme}
                >
                  {theme === 'dark' ? (
                    <Sun size={14} aria-hidden="true" />
                  ) : (
                    <Moon size={14} aria-hidden="true" />
                  )}
                </button>
                {isLocalDemo && (
                  <button
                    type="button"
                    className="icon-btn"
                    title={`Switch to ${profiles[otherMemberId].name}`}
                    aria-label={`Switch to ${profiles[otherMemberId].name}`}
                    onClick={() => onSwitchMember(otherMemberId)}
                  >
                    <ArrowLeftRight size={14} aria-hidden="true" />
                  </button>
                )}
                <button
                  type="button"
                  className="icon-btn"
                  title="Sign out"
                  aria-label="Sign out"
                  onClick={() => void onLogout()}
                >
                  <LogOut size={14} aria-hidden="true" />
                </button>
              </div>
            )}
          </div>

          {collapsed && (
            <div className="sidebar-collapsed-controls">
              <button
                type="button"
                className="icon-btn"
                title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                onClick={onToggleTheme}
              >
                {theme === 'dark' ? (
                  <Sun size={15} aria-hidden="true" />
                ) : (
                  <Moon size={15} aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                className="icon-btn"
                title="Sign out"
                aria-label="Sign out"
                onClick={() => void onLogout()}
              >
                <LogOut size={15} aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Compact Mobile Top Bar (<= 860px) */}
      <header className="mobile-top-bar">
        <div className="mobile-top-bar-inner">
          <button
            type="button"
            className="brand-mark border-0 bg-transparent p-0 cursor-pointer min-w-0"
            onClick={() => onNavigate('home')}
            aria-label="Go to Home"
          >
            <img
              src="/logo-192.png"
              alt=""
              className="brand-logo"
              width={28}
              height={28}
            />
            <span>{profiles.kari.name}</span>
            <span className="brand-separator">+</span>
            <span>{profiles.emi.name}</span>
          </button>

          <div className="header-right">
            <div className="quick-add-menu-wrap" ref={mobileQuickAddWrapRef}>
              <button
                type="button"
                className="header-add-btn"
                aria-expanded={quickAddOpen}
                aria-haspopup="menu"
                aria-controls={quickAddOpen ? 'quick-add-menu' : undefined}
                aria-label="Quick add"
                onClick={() =>
                  onOpenHeaderMenuChange((prev) => (prev === 'add' ? null : 'add'))
                }
              >
                <Plus size={14} aria-hidden="true" />
                <span>Add</span>
              </button>
              {quickAddOpen && renderQuickAddMenu('account-menu-dropdown')}
            </div>

            <button
              type="button"
              className="icon-btn shrink-0"
              title="Search everything"
              aria-label="Search everything"
              onClick={() => {
                onOpenHeaderMenuChange(null);
                onOpenGlobalSearch();
              }}
            >
              <Search size={15} aria-hidden="true" />
            </button>

            <button
              type="button"
              className="icon-btn shrink-0"
              title="Appearance"
              aria-label="Appearance"
              onClick={() => {
                onOpenHeaderMenuChange(null);
                onOpenAppearance();
              }}
            >
              <Palette size={15} aria-hidden="true" />
            </button>

            <div className="mobile-account-wrap" ref={accountWrapRef}>
              <button
                ref={accountTriggerRef}
                type="button"
                className={`account-menu-trigger ${tab === 'profiles' || tab === 'manage' ? 'active' : ''}`}
                aria-expanded={accountMenuOpen}
                aria-haspopup="menu"
                aria-controls={accountMenuOpen ? 'account-menu' : undefined}
                aria-label="Profiles and space options"
                onClick={() =>
                  onOpenHeaderMenuChange((prev) => (prev === 'account' ? null : 'account'))
                }
              >
                <MemberAvatar profile={currentMember} size="xs" />
                <span>{currentMember.name}</span>
                <ChevronDown size={13} aria-hidden="true" />
              </button>

              {accountMenuOpen && (
                <div
                  id="account-menu"
                  ref={accountMenuRef}
                  className="account-menu-dropdown"
                  role="menu"
                  aria-label="Profiles and space options"
                  onKeyDown={(e) => handleMenuKeyDown(e, accountMenuRef, accountTriggerRef)}
                >
                  <button
                    type="button"
                    role="menuitem"
                    tabIndex={-1}
                    className={`account-menu-item ${tab === 'profiles' ? 'active' : ''}`}
                    onClick={() => onNavigate('profiles')}
                  >
                    <Users size={14} aria-hidden="true" />
                    {coupleLabel}
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    tabIndex={-1}
                    className={`account-menu-item ${tab === 'manage' ? 'active' : ''}`}
                    onClick={() => onNavigate('manage')}
                  >
                    <LayoutDashboard size={14} aria-hidden="true" />
                    Manage
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    tabIndex={-1}
                    className="account-menu-item"
                    onClick={() => {
                      onToggleTheme();
                      onOpenHeaderMenuChange(null);
                    }}
                  >
                    {theme === 'dark' ? (
                      <Sun size={14} aria-hidden="true" />
                    ) : (
                      <Moon size={14} aria-hidden="true" />
                    )}
                    {theme === 'dark' ? 'Light mode' : 'Dark mode'}
                  </button>
                  {isLocalDemo && (
                    <button
                      type="button"
                      role="menuitem"
                      tabIndex={-1}
                      className="account-menu-item"
                      onClick={() => {
                        onSwitchMember(otherMemberId);
                        onOpenHeaderMenuChange(null);
                      }}
                    >
                      <ArrowLeftRight size={14} aria-hidden="true" />
                      Switch to {profiles[otherMemberId].name}
                    </button>
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    tabIndex={-1}
                    className="account-menu-item danger"
                    onClick={() => {
                      onOpenHeaderMenuChange(null);
                      void onLogout();
                    }}
                  >
                    <LogOut size={14} aria-hidden="true" />
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>
    </>
  );
};
