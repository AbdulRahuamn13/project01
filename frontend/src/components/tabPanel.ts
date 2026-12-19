/** Props for the panel that belongs to <Tabs idPrefix=…>. */
export function tabPanelProps(idPrefix: string, active: string) {
  return {
    role: 'tabpanel' as const,
    id: `${idPrefix}-panel`,
    'aria-labelledby': `${idPrefix}-tab-${active}`,
    tabIndex: 0,
    className: 'tab-panel',
  }
}
