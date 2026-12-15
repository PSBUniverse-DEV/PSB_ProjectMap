# Project Map User Guide

This guide explains the main Project Map features in everyday terms. Use **On this page** to jump to a section.

[Back to Project Map](/project-map)

> **Quick tip:** Read the words beside a color. Some colors are chosen by your administrator, and the same color can mean different things in different parts of Project Map.

## Start here

The main screen has two work areas: **Projects** and **Runs**. The links along the top open pages such as **Run Master List**, **Run Calendar**, and **Analytics**. You may not see every link because access can differ by role.

**What to know:** A missing button or a **View only** label usually means your account can’t use that action or edit that record. It does not necessarily mean something is broken.

**Example:** You can open **Projects**, but you don’t see **Analytics**. Ask your administrator whether your role has access to Analytics.

## Projects and the map

### How to: Find a location and create a project

**Use this when:** You need to add a project for a new job site.

**Find it:** On **Projects**, the map search is above the map and project list.

:::guide-control project-search
:::

#### Examples to try in map search

Try **one example at a time** in the map search above the map:

- Street address: `1234 Main St, Ashland, OH`
- City and state: `Ashland, OH`
- ZIP code: `44805`
- Place or business name: `Ashland University`
- Decimal coordinates: `40.8612, -82.3201` — latitude comes first, longitude second.
- Degrees/minutes/seconds: `40°51'40.3"N 82°19'12.4"W`
- Google Maps place link: `https://www.google.com/maps/place/Ashland+University/@40.8612,-82.3201,15z`

Google Maps links need to include coordinates for this search to read them; not every Google Maps link will work. These examples are for the **map search above the map**, not the **Project Address** field inside the project form.

The map search finds a location. For example, **Ashland University** is a place to search for. **Client Name** in the project form is the customer or business name; use a fictional name such as `Sample Farm Co.`. After you select a map result, the pin popup offers **Create Project** when your role has project-creation access. Choosing it opens the form with **Project Address** pre-filled from that result. Confirm the address, then choose a **Project Status** from the options available to your account.

1. Open **Projects**.
2. In the map search, enter an address, city, ZIP code, place name, coordinates, or a Google Maps link.
3. Press Enter or choose **Search**, then choose the matching result to place a pin.
4. In the popup attached to the selected map pin, choose **Create Project**.
5. Enter a **Client Name**, such as `Sample Farm Co.`. Confirm the pre-filled **Project Address**, then choose an available **Project Status**.
6. Fill in any other required fields marked with an asterisk, add any other details you have, then choose **Create Project** to save.

**You should see:** The new project in the project list and a pin at its location.

**If it doesn’t work:** Try a complete address, ZIP code, landmark, city and state, coordinates, or a Google Maps link. Check that you chose the correct search result before creating the project.

### How to: Search and filter projects

**Use this when:** You want to find a project or narrow the map to a smaller group.

**Find it:** Above the project list, use **Search...** and **Filters**.

:::guide-control project-filter
:::

1. Type a search term in **Search...** above the project list.
2. Choose a project status tab to see projects with that status.
3. For more specific results, open **Filters** and choose the status, state, dealer, or date options you need.
4. Choose **Apply Filters**.
5. To remove the filters, choose **Clear All**. Use **Show Labels** to turn map labels on or off.

**You should see:** The project list and map narrowed to matching projects.

**If it doesn’t work:** Choose **Clear All** and check whether the project appears without filters.

### How to: Edit a project

**Use this when:** A project detail needs to be updated.

**Find it:** Select a project, open its details drawer, and look for **Edit project**.

:::guide-control project-edit
:::

1. Select the project from the list or map.
2. Choose **Edit project**, if it is available.
3. Change the details you need. For example, update **Arrival From** or **Arrival By** if the customer’s arrival window changes.
4. Choose **Save Changes**. Choose **Cancel** to leave without saving.

**You should see:** The project details updated with the information you saved.

**If it doesn’t work:** Your role or the project’s status may prevent editing. A user with view-only access can open project details but may not see **Edit project**.

### How to: Read project details, add a comment, or attach a file

**Use this when:** You need to review a project or share an update with teammates.

**Find it:** Open a project’s details drawer, then choose **Comments**, **Files**, or **Project Status History**.

:::guide-control project-comments
:::

1. Select the project from the list or map.
2. Review its building information, location, schedule, and any linked run.
3. To add a comment, open **Comments**, enter your update in **Write a comment...**, and choose **Post**.
4. To view or attach a document or photo, open **Files** and use its file controls.
5. To review recorded status changes, find **Project Status History** in the project details.

**You should see:** Your comment or file listed with the project, when your role allows that action.

**If it doesn’t work:** If a comment or file action is missing or unavailable, ask your administrator whether your role allows it.

## Runs and route planning

### How to: Create a run

**Use this when:** You are planning a route for one or more projects.

**Find it:** Open **Runs**. The **+ New Run** button is above the Runs list.

:::guide-control run-create
:::

1. Open **Runs**.
2. Choose **+ New Run**.
3. Fill in the required **Run Name**, **Origin**, **Status**, and **Run Date**.
4. Add an **Installer** or **Remarks** if you have them.
5. Choose **Create Run**.

**You should see:** The new run in the Runs list. For example, you could name it “North Texas Loop.”

**If it doesn’t work:** Check that every required field is filled in. The required fields have an asterisk.

### How to: Add projects to a run and update its route

**Use this when:** You want to add map projects as stops or change a route’s stop order.

**Find it:** Select the run, right-click a project marker for **Add to Run**, then use **Recalculate** in the run’s Stops area.

:::guide-control run-route
:::

1. Open **Runs** and select the run you want to update.
2. On the map, right-click the marker for the project you want to add.
3. Choose **Add to Run**.
4. If asked about the project’s arrival date, choose **Yes** to change it to the run date, or **No** to keep its current date while adding it. If no date question appears, the project is added directly.
5. Open the run details. Drag a stop to change the stop order.
6. Choose **Recalculate** to redraw the route and update its distance and drive time.

**You should see:** The project listed as a stop. After recalculating, the route details reflect the current stop order.

**If it doesn’t work:** Confirm you selected the intended run before choosing **Add to Run**. If editing controls are unavailable, your role or the run’s status may prevent changes.

## Run Master List

### How to: Find a run and review its stops

**Use this when:** You need to check a route or the projects assigned to it.

**Find it:** Open **Run Master List**, then choose a run and use **Run Data** or **Project Data**.

:::guide-control run-master-review
:::

1. Open **Run Master List**.
2. Search by run name, run code, origin, or installer.
3. Open the run you want to review.
4. Choose **Run Data** to review the route details or **Project Data** to review its stops.
5. In **Project Data**, choose the paperclip for a stop to view the files attached to that project.

**You should see:** The selected run’s information and its list of stops.

**If it doesn’t work:** The list opens on open runs. To include finished runs, include a finished status in the status filter or clear that filter.

### How to: Print a manifest

**Use this when:** You need a route sheet showing the run’s stops.

**Find it:** The run’s row actions in **Run Master List** include **Print Manifest**.

:::guide-control run-manifest
:::

1. Find the run in **Run Master List**.
2. Check that the run and stops are correct.
3. Choose **Print Manifest**.

**You should see:** A printable route sheet for that run.

**If it doesn’t work:** Check that you selected the intended run and that it has the stops you expect.

### How to: Prepare and print a paid sheet

**Use this when:** You need to record installer payment details for a run.

**Find it:** In **Run Master List**, choose **Edit** on a run to open its Paid Sheet.

:::guide-control run-paid-sheet
:::

1. Find the run in **Run Master List** and choose **Edit** to open its Paid Sheet.
2. Enter the **Installer** and any payment or signature details you have.
3. In the stop-by-stop table, set a **Payment Method** for every stop. Add reference numbers or notes if needed.
4. Save the changes.
5. Choose **Print Paid Sheet** for the run.

**You should see:** A printable paid sheet with the run and stop payment details.

**If it doesn’t work:** **Print Paid Sheet** appears only when the run has an **Installer** and every stop has a **Payment Method**. Ask your administrator if you cannot edit the Paid Sheet.

## Run Calendar

### How to: Find and review a run by date

**Use this when:** You want to see what is scheduled for a day or month.

**Find it:** Open **Run Calendar** and use the status filters and month controls near the top.

:::guide-control run-calendar
:::

1. Open **Run Calendar**.
2. Choose **All**, **On Track**, **Behind**, **Rescheduled**, or **Completed / Cancelled** to narrow the runs shown.
3. Search the run list by run, customer, or team if you know what you are looking for.
4. Use **Prev**, **Today**, or **Next**, or choose a month in the month picker.
5. Choose a day number to see its summary, then choose a run to open its details.

**You should see:** The runs scheduled for the selected date or month and the details for the run you opened.

**If it doesn’t work:** Runs without a date cannot appear on the calendar. Completed and cancelled runs load for the last three months by default; choose **this year** in the finished-runs range to look further back in the current year.

## Analytics

### How to: Filter reports and look at the records behind a number

**Use this when:** You want to review a certain time period, state, or building category.

**Find it:** The **Period**, **State**, **Building category**, **Apply**, **Reset**, and **Refresh** controls are along the top of **Analytics**.

:::guide-control analytics-filter
:::

1. Open **Analytics**.
2. Choose a **Period**, **State**, or **Building category**.
3. For a custom period, enter **From** and **To**, then choose **Apply**.
4. Choose **Reset** to return to the default filters, or **Refresh** to request the latest numbers.
5. Choose **Table** on a report to read its values in a table. Where available, choose a chart bar or table row to see the records behind that number.

**You should see:** The reports update to match the selected filters. For example, choose **Last 30 days** and a state to review recent work in that state.

**If it doesn’t work:** Custom dates are not used until you choose **Apply**. **State** and **Building category** filter projects; cancelled runs are not included in run totals.

### How to: Keep reports easy to find

**Use this when:** You want your most-used reports to appear first.

**Find it:** Each report card has **Table**, **Pin** or **Unpin**, and arrow controls when pinning is available.

:::guide-control analytics-pin
:::

1. On a report, choose **Pin**.
2. Use the arrow controls on a pinned report to move it earlier or later.
3. Choose **Unpin** if you no longer want it in the pinned group.

**You should see:** Pinned reports grouped ahead of the other reports in your chosen order.

**If it doesn’t work:** Report pinning may not be available for your account. Ask your administrator if the controls are missing.

## What the colors mean

The colored squares below are **dummy examples** to show how color and labels can appear together. They are not screenshots, and they may not match the colors your administrator chose.

**What to know:** A color by itself does not always mean “good,” “bad,” or “finished.” Read the words beside it. In particular, map pins can show a state color while the project’s status has a different color.

### A project pin and its status

| Where you look | Dummy example | What it means |
| --- | --- | --- |
| Map pin | 🟩 📍 Sample Farm — Texas | In this example, Texas is set to green, so the map pin is green. |
| Project status label | 🟪 Waiting for Permit | The project’s status is “Waiting for Permit.” Purple is just the color chosen for that status in this example. |

**Example:** Sample Farm can have a green map pin and a purple **Waiting for Permit** label at the same time. The pin shows the state color; the label tells you the project’s status. In your Project Map, the actual colors may be different.

### Project and run status colors

| Dummy status label | Example color | What to read |
| --- | --- | --- |
| 🟪 Waiting for Permit | Purple | The project is waiting for a permit in this example. |
| 🟦 Scheduled | Blue | The run has the “Scheduled” status in this example. |

Your administrator chooses these status colors in Setup. They can choose different colors, so the status words—not the example colors—tell you what stage the project or run is in. The same status could look different in another setup.

### Run Calendar labels

These labels describe the run’s dates, not the administrator-chosen color for its run status.

| Calendar label | Dummy run date | What it means |
| --- | --- | --- |
| 🟢 **On Track** | Today is June 10; run date is June 12 | The unfinished run is dated today or later. |
| 🔴 **Behind** | Today is June 10; run date is June 9 | The unfinished run is dated before today. |
| 🟠 **Rescheduled** and 🟢 **On Track** | Originally June 8; now June 12; today is June 10 | The date changed, and the new date is today or later. Both labels can apply. |

**What to know:** A run can be **Rescheduled** and **Behind** too—for example, if it was moved to a date that has already passed. **Completed / Cancelled** groups runs whose statuses are marked **Finished** in Setup. Each run’s own status label can still have its separately chosen color.

### Amounts and the update bell

| What you see | Dummy example | What it means |
| --- | --- | --- |
| Red **Repairs** amount | 🔴 Repairs: $350 | This amount belongs to repair work. It does not mean the amount is negative. |
| Green **Project Subtotal** amount | 🟢 Project Subtotal: $12,500 | This is a regular project amount. Green does not mean the project is finished. |
| Red number on the bell | 🔴 3 | Three open projects or runs have not been updated for the configured number of days. It is a count, not a warning level. |

The bell uses 14 days by default, but an administrator can change that in Setup.

### Colors in the project popup

The popup uses highlight colors to help separate **Permit Status**, **Welcome Call Status**, and **Confirmation Status**. The words give the actual values.

| Dummy popup details | What to read |
| --- | --- |
| **Permit Status:** 🟣 Submitted | “Submitted” is the permit status in this example. |
| **Welcome Call Status:** 🔵 Complete | “Complete” is the welcome call status in this example. |
| **Confirmation Status:** 🟠 Waiting | “Waiting” is the confirmation status in this example. |
| **Permit Status:** gray dash | No permit status has been set. |

These sample values and colors are for explanation only. Your actual labels and configured status colors may differ.

## Setup for administrators

### How to: Change a project status or state color

**Use this when:** You have Setup access and need to change a color used in Project Map.

**Find it:** Open **Project Map Setup** → **Tables** → **Project Statuses** or **States**, then choose **Edit**.

:::guide-control setup-color
:::

1. Open **Project Map Setup**.
2. Under **Tables**, choose **Project Statuses** to change a project status color, or **States** to change a state color.
3. Find the row you want and choose **Edit**.
4. Change **Display Color**.
5. Choose **Save Changes**.

**You should see:** The selected status or state shown with the saved color in Project Map.

**If it doesn’t work:** Your account may not have permission to change Setup. Ask your administrator for help. Remember, a map pin can use its state color instead of the project status color.
