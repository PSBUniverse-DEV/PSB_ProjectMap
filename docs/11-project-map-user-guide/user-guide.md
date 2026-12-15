# Project Map User Guide

This guide explains the main Project Map features in everyday terms. Use **On this page** to jump to a section.

[Back to Project Map](/project-map)

> **Quick tip:** Read the words beside a color. Some colors are chosen by your administrator, and the same color can mean different things in different parts of Project Map.

## Start here

The main screen has two work areas: **Projects** and **Runs**. The links along the top open pages such as **Run Master List**, **Run Calendar**, and **Analytics**. You may not see every link because access can differ by role.

**What to know:** A missing button or a **View only** label usually means your account can’t use that action or edit that record. It does not necessarily mean something is broken.

**Example:** You can open **Projects**, but you don’t see **Analytics**. Ask your administrator whether your role has access to Analytics.

## Projects and the map

### Find a location

1. Open **Projects**.
2. Enter an address, city, ZIP code, place name, coordinates, or a Google Maps link in the map search.
3. Press Enter or choose **Search**, then choose the matching result.
4. Choose **Create Project** to start a project at that location.

**Example:** To add a job in Dallas, search for its street address, choose the correct search result, and then choose **Create Project**. Check the address before saving so the pin is in the right place.

### Find and filter projects

Use **Search...** above the project list to narrow the list. Choose a project status tab to see that status. For more specific results, open **Filters**, choose the options you need, and choose **Apply Filters**. Choose **Clear All** to remove the filters.

The filters include workflow status, state, dealer, order-received dates, scheduled dates, and arrival dates. **Show Labels** turns map labels on or off.

**Example:** To focus on projects in one state, open **Filters**, choose that state, and choose **Apply Filters**. If a project you expect is missing, clear the filters and check again.

### Create or edit a project

After choosing a location from the map search, fill in the required fields marked with an asterisk. These include **Client Name**, **Project Address**, and **Project Status**. Add any other details you have, then choose **Create Project**.

To change a project, select it from the list or map and choose **Edit project** if that button is available. Make the changes and choose **Save Changes**. Choose **Cancel** to leave without saving.

**Example:** If a customer’s arrival window changes, open that project, choose **Edit project**, update **Arrival From** or **Arrival By**, and choose **Save Changes**.

**What to know:** Available actions depend on your access. A user with view-only access can open the project details but may not see **Edit project**.

### Project details, comments, and files

Select a project in the list or on the map to open its details. The details include building information, location, schedule, and any run assigned to the project. If the run name is a link, choose it to open the run.

Use **Comments** for updates other teammates should read. Use **Files** to view or attach documents and photos when your role allows it. **Project Status History** shows recorded status changes. Projects in a repair status may also show a repair form.

**Example:** To share a site photo with the team, open the project, choose **Files**, and attach the photo. To see whether the project’s status changed, look at **Project Status History**.

## Runs and route planning

Choose **Runs** to see run work. Use the status tabs, **Search runs...**, or **Filters** to narrow the list. The filters include run dates, origin addresses, and states.

Choose **+ New Run** to make a run. Fill in the required **Run Name**, **Origin**, **Status**, and **Run Date**. You can also add an **Installer** and **Remarks**, then choose **Create Run**.

To add a project as a stop, right-click its map marker and choose **Add to Run**. Choose the run it belongs to. Open the run to review its stops. If you change the order of the stops, choose **Recalculate Run** so the route information is updated.

**Example:** Imagine you are planning a “North Texas Loop.” Create the run with its origin and date, then add the projects that should be visited. Check the stop order before recalculating the route.

**What to know:** A run’s status and your role affect which changes you can make. You may be able to open a run even when you cannot edit it.

## Run Master List

Open **Run Master List** to review runs and their stops. Choose a run to see its details. To see files attached to a project on the run, open **Project Data** and choose the paperclip for that stop.

Choose **Print Manifest** to print the route sheet for a run.

**Example:** Before printing a manifest, open the run and check that its stops are the ones the installer should visit.

To print a paid sheet, the run needs an **Installer**, and every stop needs a **Payment Method**. If printing is unavailable, check those details first.

## Run Calendar

Open **Run Calendar** to see runs on the dates they are scheduled. Use the tabs **All**, **On Track**, **Behind**, **Rescheduled**, and **Completed / Cancelled** to narrow what is shown. Search the run list by run, customer, or team.

Use the month controls to move to another month, choose **Today**, or pick a month. Choose a day number to see that day’s summary. Choose a run in the summary to open its details.

**Example:** If you want to check next month’s work, move to that month, choose **All**, and select a run to see its stops and details.

Completed and cancelled runs load for the last three months by default. Choose **this year** in the finished-runs range to look further back in the current year. Runs without a date cannot be placed on the calendar.

## Analytics

Open **Analytics** to look at project and run reports. Choose a **Period**, **State**, or **Building category** to narrow the reports. For a custom period, enter **From** and **To**, then choose **Apply**. Choose **Reset** to return to the default filters, or **Refresh** to request the latest numbers.

**Example:** To review recent work in one state, choose **Last 30 days** and that state. Then look at the reports. Where a chart or table supports it, choose a bar or row to see the records behind the number.

You can pin a report to keep it in your preferred group and use its arrow controls to move it earlier or later. The **State** and **Building category** filters apply to projects. Cancelled runs are left out of run totals.

## What the colors mean

Colors help you scan the screen, but they are not one universal code for “good,” “bad,” or “finished.” Look at the label beside the color too.

### Project map pins

A project pin uses its state’s color when one is set in Setup. If there is no state color to use, it falls back to the project status color.

**Example:** If Setup gives Texas a green color and a project’s status is purple, its map pin can be green because the pin is showing the state color. Open the project details and read its status label to see the workflow status.

### Project and run status colors

Project and run status colors are chosen in Setup. The color follows the status name in places such as status tabs, labels, and some reports. The color does not have a fixed meaning across every Project Map setup.

**Example:** If your administrator sets **Waiting for Permit** to purple, purple means **Waiting for Permit** in your setup. Another team could choose a different color for the same status.

### Run Calendar schedule labels

The calendar’s **On Track**, **Behind**, and **Rescheduled** labels are based on run dates:

- **On Track** means an unfinished run is dated today or later.
- **Behind** means an unfinished run is dated before today.
- **Rescheduled** means the run date changed from its original date. A run can be both **Rescheduled** and **On Track**, or both **Rescheduled** and **Behind**.
- **Completed / Cancelled** groups run statuses marked **Finished** in Setup. Each run’s own status label can still have its separately chosen status color.

**Example:** If today is June 10, an unfinished run dated June 12 is **On Track**. One dated June 9 is **Behind**. If a run was first set for June 8 and later moved to June 12, it is **Rescheduled** and **On Track**.

### Repair amounts and the update bell

A red **Repairs** amount means the amount belongs to repair work; it does not mean the amount is negative. A green **Project Subtotal** is the regular project amount; it does not mean the project is finished.

The red number on the bell shows how many open projects or runs have not been updated for the configured number of days. The default is 14 days, but Setup can use a different number.

**Example:** If the bell shows **3**, it means three items are waiting for an update. It is a count, not a warning level or project status.

### Colors in the project popup

The map popup uses different highlight colors to separate **Permit Status**, **Welcome Call Status**, and **Confirmation Status**. The words inside those labels tell you the actual status. A dash means no value is set.

## Setup for administrators

The **Project Map Setup** page is only available to accounts with Setup access. Its sections manage project and run statuses, origin addresses, states, building categories, permit statuses, welcome call statuses, confirmation statuses, payment methods, status cascade rules, role tabs, and general settings.

**Example:** An administrator can set the color for a project status or state in Setup. That changes how the color is used in Project Map; it does not mean the color has the same meaning everywhere else.

If you do not have Setup access, ask your administrator for help. Do not change status names, colors, or role access unless that is part of your job.
