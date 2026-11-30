# SmartStock UAT Script

| | |
|---|---|
| Product | SmartStock, stock ordering and inventory management |
| Client | NorthGate Supplies Ltd, represented by Sarah Mitchell, Operations Manager |
| Version | Release candidate, tag `v0.9.0-rc` |
| Staging URL | <https://smartstock-ict-305.onrender.com/> |
| Date | |
| Session type | Online |

## How this session works

Gurkirat Singh facilitates the session. Navpinderdeep Singh Thind takes the minutes.

The session runs against the staging site listed above, which serves the tagged release candidate
`v0.9.0-rc`. Nothing is tested on a developer machine.

Test logins are shared with Sarah privately before the call. They are never written in this
script, in the repository, or in the minutes.

Sarah runs each case herself while sharing her screen. Two cases use the supplier portal, which
needs a supplier contact login that Sarah does not hold. For those two the facilitator drives and
Sarah watches and decides the result.

For each case Sarah marks Pass or Fail and may add a comment. A case passes only if the expected
result matches what she sees. If she is unsure, the case is marked Fail and the doubt is written
in the comment.

Every failed case is written up by the team as a GitHub issue with the `bug` label, fixed in a
pull request, and then retested. The defect log records that trail.

The data is reset to the seed data before the session starts, so the products, suppliers and
orders named in the tasks are present. Anything Sarah creates or changes during the session stays
until the next reset.

The session is planned for about 60 minutes. Each case takes 2 to 4 minutes.

## Before the session

The team completes this checklist before the call starts.

- [ ] Staging database reset and re-seeded, using a private `SEED_PASSWORD` (not the default
      in the repo).
- [ ] `supabase-hardening.sql` re-run in the Supabase SQL editor after the reset.
- [ ] Seed data checked: 40 products, Alerts page shows 8 low-stock products.
- [ ] Test logins for all four roles sent to Sarah privately, not in the repository.
- [ ] CI green on `main` at tag `v0.9.0-rc`.
- [ ] Render confirmed to be serving the tagged commit.
- [ ] Staging opened once shortly before the call so the first page load is not slow.
- [ ] Facilitator signed in to a supplier contact account ready for the two supplier cases.
- [ ] Minutes document open and the screen share tested.
- [ ] This script open and ready to fill in.

## Test cases

| UAT ID | Story | Tester | Sign in as | Task | Expected result | Pass/Fail | Comments |
|---|---|---|---|---|---|---|---|
| UAT-01 | US-01 (#8) | Sarah Mitchell | Admin account | 1. Open the staging site. 2. Enter the admin email with a wrong password and select Sign in. 3. Read the message. 4. Enter the correct password and sign in. | The failed attempt shows one general message that does not say whether the email or the password was wrong. The correct attempt signs in and opens the Dashboard, which shows cards for Users, Active suppliers, Products and Low stock. | | |
| UAT-02 | US-14 (#21) | Sarah Mitchell | Manager account | 1. Sign in. 2. Read the panel of orders waiting for approval on the Dashboard. 3. Open Purchase orders. 4. Filter the list to Pending approval. 5. Compare the two. | The dashboard panel lists the same orders as the filtered list, and the counts match. Each row shows the order number and its total. | | |
| UAT-03 | US-04, US-05 (#11, #12) | Sarah Mitchell | Staff account | 1. Open Products and select the button to add a product. 2. Enter a new SKU, a name, a category, a supplier and an opening quantity of 20. 3. Save. 4. Open the new product and read its stock and its history. 5. Add a second product reusing the same SKU and try to save. 6. Return to Products and search for the first product by name, then filter by its category. | The product saves and shows 20 in stock with one opening entry in its history. The second save is refused with a message that a product with that SKU already exists. The search and the category filter both find the product. The list shows 20 products per page. | | |
| UAT-04 | US-06 (#13) | Sarah Mitchell | Staff account | 1. Open Record stock. 2. Choose Espresso Beans 1kg, which has 3 in stock. 3. Set the direction to stock out, quantity 6, choose a reason and select Record movement. 4. Read the message. 5. Change the quantity to 1 and record it. 6. Open the product and read its history. | The first attempt is refused because there is not enough stock, and the balance stays at 3. The second attempt is accepted, the stock shows 2, and the history shows the movement with the new balance of 2. | | |
| UAT-05 | US-07 (#14) | Sarah Mitchell | Staff account | Use the keyboard only for this case. Do not use the mouse or trackpad. 1. Sign in using Tab and Enter. 2. Press Tab once from the top of the page and use the skip link to jump to the main content. 3. Press Shift+Tab back out of the content to Alerts in the side menu, four stops back, and press Enter. 4. Read the list and the count beside the bell at the top. | Every step can be completed with the keyboard. The item that has focus is always visible on screen. The Alerts page lists 8 products that are at or below their minimum, worst shortfall first, with how many are needed. The count beside the bell is 8 and matches the list. | | |
| UAT-06 | US-10 (#17) | Sarah Mitchell | Staff account | 1. Open Purchase orders and start a new order. 2. Choose Harbourline Beverages as the supplier. 3. Try to submit it for approval with no lines. 4. Add a line and try to choose a product belonging to a different supplier. 5. Add a product that does belong to Harbourline Beverages, set a quantity and save the draft. 6. Submit it for approval. 7. Try to edit it. | Submitting with no lines is refused with a message to add a line first. A product from a different supplier cannot be added. The order submits once it has a valid line. After submitting, the order can no longer be edited, and Edit is no longer offered. | | |
| UAT-07 | US-11 (#18) | Sarah Mitchell | Manager account | 1. Open Purchase orders and open PO-00043, which is waiting for approval. 2. Select Reject and try to confirm without typing a reason. 3. Cancel out of the reject dialog. 4. Select Approve and confirm. 5. Read the order after it updates. | Rejecting without a reason is refused and asks for one. Approving succeeds, and the order then shows as approved with the approver's name and the date and time. | | |
| UAT-08 | US-11 (#18) | Sarah Mitchell | Staff account | 1. Open Purchase orders. 2. Open PO-00042, which is still waiting for approval. 3. Look at the actions offered at the top of the order. | No Approve button and no Reject button are offered. The only actions are Cancel order and Print. Inventory staff cannot approve an order, including one they raised. | | |
| UAT-09 | US-12 (#19) | Gurkirat Singh | Supplier contact account | 1. Sign in as the supplier contact for Harbourline Beverages. 2. Read the list of orders shown. 3. Open the approved order PO-00046. 4. Select Mark as shipped and confirm. 5. The facilitator then signs in as inventory staff and opens the same order. | The supplier sees only Harbourline Beverages orders and no other company's orders. Marking PO-00046 as shipped succeeds, and the timeline records the supplier contact and the time. The business side then shows PO-00046 as shipped. | | |
| UAT-10 | US-12 (#19) | Gurkirat Singh | Supplier contact account | 1. Still signed in as the Harbourline Beverages contact, note the web address of one of your own orders. 2. Change the order number in the address bar to the number of an order belonging to another supplier company. 3. Press Enter. | The other company's order does not open. A clear refusal message is shown saying the order belongs to another supplier. No order details, products or prices from the other company are shown. | | |
| UAT-11 | US-13 (#20) | Sarah Mitchell | Staff account | 1. Open Receive stock from the side menu. 2. Open PO-00041 from the list of orders waiting to be received. 3. Note the quantity ordered on the first line. 4. Enter a received quantity larger than the outstanding amount and try to save. 5. Change it to part of the outstanding amount, add a delivery reference and save. 6. Open the product on that line and read its history. | Receiving more than is still owed is refused and nothing changes. The part delivery is accepted, the product stock rises by the amount received, the delivery shows in the product history, and the order status changes to partly received. | | |
| UAT-12 | US-15 (#22) | Sarah Mitchell | Manager account | 1. Open Reports. 2. Choose the Low stock report and run it. 3. Compare the figures in the chart with the figures in the table. 4. Select Export CSV. 5. Open the downloaded file in Excel. | The chart and the table show the same figures. The file downloads and opens in Excel with the same rows as the table. Product names are readable, including any accented characters, and no cell is treated by Excel as a formula. | | |
| UAT-13 | US-03 (#10) | Sarah Mitchell | Admin account | 1. Open Suppliers and add a new supplier with a name, a contact person and a lead time. 2. Save and find it in the list. 3. Open it again, change the contact person and save. 4. Deactivate an existing supplier that is used by past orders. 5. Open one of those past orders. | The new supplier appears in the list and the edit is kept. The deactivated supplier is marked inactive rather than removed, and the past order still shows that supplier's details. | | |
| UAT-14 | US-08 (#15) | Sarah Mitchell | Admin account | 1. Open Users and add a new user with the supplier role, leaving the supplier company blank. 2. Try to save. 3. Choose a supplier company and save. 4. Find your own admin account in the Users list and try to select Deactivate. | Saving a supplier user without a company is refused and asks for one. Choosing a company allows the user to be created. The Deactivate button on your own account is greyed out and cannot be pressed. Hovering over it shows: You cannot deactivate your own account. | | |
| UAT-15 | US-09 (#16) | Sarah Mitchell | Admin account | 1. Open Settings and choose the Categories tab. 2. Add a new category. 3. Open the add product form and check the new category is in the category list. 4. Return to the Categories tab and try to delete a category that products already use, such as Beverages. | The new category is saved and appears in the product form. Deleting a category that is in use is refused, the message says how many products use it, and the category is kept. | | |
| UAT-16 | US-02 (#9) | Sarah Mitchell | Staff account | 1. Open your profile. 2. Enter the current password and a new password of at least 8 characters, and confirm it. 3. Save. 4. Sign out and sign in with the new password. 5. Sign out and try the old password. 6. Sign in again and change the password back to the one you were given. | The change is accepted. The new password signs you in. The old password is refused. The password can be set back to the original. | | |

## Defect log

Filled in during and after the session. One row per failed case.

| Bug ID | UAT ID | What went wrong | Severity | GitHub issue | Fixed in PR | Retest result |
|---|---|---|---|---|---|---|
| | | | | | | |
| | | | | | | |
| | | | | | | |
| | | | | | | |
| | | | | | | |
| | | | | | | |

Severity guide. High means a core task cannot be completed or data is wrong. Medium means the task
can be completed but the result is confusing or needs a workaround. Low means wording, layout or
polish.

## Client sign-off

Decision:

☐ Accepted  ☐ Accepted with conditions  ☐ Not accepted

Conditions, if any:

.................................................................................................

.................................................................................................

.................................................................................................

Name: .............................................................................

Role: .............................................................................

Signature: ........................................................................

Date: .............................................................................

Sarah signs digitally during the call.

### Team members present

| Name | Role in the team | Role in this session |
|---|---|---|
| Gurkirat Singh | QA lead and Scrum master | Facilitator |
| Navpinderdeep Singh Thind | Client liaison / Product Owner proxy; Documentation lead | Minutes |
| Mohammadanas Tintoiya | Tech lead | Observer, logs defects |
| Raja Usman Aftab | DevOps lead | Observer, confirms the deployed version |
