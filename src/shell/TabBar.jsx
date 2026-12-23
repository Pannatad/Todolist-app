import { useMediaQuery } from '../ui';
import { AgentIcon, MoreIcon } from './navIcons';
import { MORE_TAB_IDS, PRIMARY_TAB_IDS, TABS } from './tabs';

/**
 * Floating iOS 26 tab bar: a material capsule with a selection lens that
 * glides between tabs, plus a detached circular button for the agent.
 * Phones show four tabs and "More"; tablets have room for every tab.
 */
const TabBar = ({ selectedTab, onSelect, onMore, moreOpen, onAgent }) => {
  const showAllTabs = useMediaQuery('(min-width: 40rem)');
  const tabItems = TABS
    .filter((tab) => showAllTabs || PRIMARY_TAB_IDS.includes(tab.id))
    .map((tab) => ({
      ...tab,
      active: tab.id === selectedTab,
      onClick: () => onSelect(tab.id),
    }));
  const items = showAllTabs ? tabItems : [
    ...tabItems,
    {
      id: 'more',
      label: 'More',
      icon: MoreIcon,
      active: MORE_TAB_IDS.includes(selectedTab),
      onClick: onMore,
      popup: true,
    },
  ];
  const activeIndex = items.findIndex((item) => item.active);

  return (
    <div className="tab-bar-dock">
      <nav
        className={`tab-bar${showAllTabs ? ' tab-bar--all' : ''}`}
        aria-label="Primary navigation"
        style={{ '--tab-count': items.length, '--tab-index': Math.max(0, activeIndex) }}
      >
        <span className="tab-bar__lens" aria-hidden="true" data-hidden={activeIndex < 0 ? 'true' : undefined} />
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              className={`tab-bar__item${item.active ? ' is-active' : ''}`}
              aria-current={item.active ? 'page' : undefined}
              aria-haspopup={item.popup ? 'dialog' : undefined}
              aria-expanded={item.popup ? moreOpen : undefined}
              onClick={item.onClick}
            >
              <Icon size={25} />
              <span className="tab-bar__label">{item.label}</span>
            </button>
          );
        })}
      </nav>
      <button type="button" className="tab-bar-agent" onClick={onAgent} aria-label="Ask your agent" title="Ask your agent">
        <AgentIcon size={25} />
      </button>
    </div>
  );
};

export default TabBar;
