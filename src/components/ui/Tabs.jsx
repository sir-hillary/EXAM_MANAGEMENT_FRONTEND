import { useRef } from "react";

/**
 * Tab bar with roving tabindex and Arrow/Home/End keyboard navigation.
 * Preserves the historical {tabs, active, onChange} API and styling;
 * panels themselves remain the caller's responsibility (pair with
 * role="tabpanel" where a panel is rendered).
 */
const Tabs = ({ tabs, active, onChange, ariaLabel }) => {
  const refs = useRef(new Map());

  const focusTab = (index) => {
    const tab = tabs[index];
    if (!tab) return;
    onChange(tab.key);
    refs.current.get(tab.key)?.focus();
  };

  const onKeyDown = (event, index) => {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      focusTab((index + 1) % tabs.length);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      focusTab((index - 1 + tabs.length) % tabs.length);
    } else if (event.key === "Home") {
      event.preventDefault();
      focusTab(0);
    } else if (event.key === "End") {
      event.preventDefault();
      focusTab(tabs.length - 1);
    }
  };

  return (
    <div className="border-b border-gray-200 mb-4 overflow-x-auto">
      <div className="flex gap-1 min-w-max" role="tablist" aria-label={ariaLabel}>
        {tabs.map((tab, index) => {
          const selected = active === tab.key;
          return (
            <button
              key={tab.key}
              ref={(node) => {
                if (node) refs.current.set(tab.key, node);
                else refs.current.delete(tab.key);
              }}
              type="button"
              role="tab"
              id={`tab-${tab.key}`}
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              onClick={() => onChange(tab.key)}
              onKeyDown={(event) => onKeyDown(event, index)}
              className={`px-3.5 py-2 text-sm font-medium border-b-2 whitespace-nowrap transition-colors ${
                selected
                  ? "border-brand-600 text-brand-700"
                  : "border-transparent text-gray-500 hover:text-gray-700"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default Tabs;
