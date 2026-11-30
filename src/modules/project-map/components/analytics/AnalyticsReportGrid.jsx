"use client";

import { Children, cloneElement } from "react";
import { arrangeAnalyticsReports } from "../../data/projectMap.analytics";

/**
 * Lays out the Analytics reports: the pinned ones first, in pin order, then
 * the rest under their headings. Write the page's <h3> headings and
 * <AnalyticsChartCard reportKey="..."> cards as direct children, in their
 * usual order. Everything stays in one list with fixed keys, so a report that
 * moves keeps its own state (for example its Table view).
 * pins: pinned report names, or null when pinning is off.
 * onToggle(key) / onMove(key, step): step is -1 (earlier) or 1 (later).
 */
export default function AnalyticsReportGrid({ pins, onToggle, onMove, headingStyle, children, ...gridProps }) {
  const items = Children.toArray(children).map((node) => (
    node.props?.reportKey ? { key: node.props.reportKey, node } : { heading: true, node }
  ));
  const { pinned, rest } = arrangeAnalyticsReports(items, pins || []);

  const show = (item) => {
    if (item.heading) return item.node;
    const position = pinned.indexOf(item);
    return cloneElement(item.node, {
      key: `report-${item.key}`,
      pin: pins === null ? null : {
        pinned: position >= 0,
        canMoveBack: position > 0,
        canMoveForward: position >= 0 && position < pinned.length - 1,
        onToggle: () => onToggle(item.key),
        onMove: (step) => onMove(item.key, step),
      },
    });
  };

  const nodes = [...pinned, ...rest].map(show);
  if (pinned.length > 0) nodes.unshift(<h3 key="pinned-heading" style={headingStyle}>📌 Pinned</h3>);

  return <div {...gridProps}>{nodes}</div>;
}