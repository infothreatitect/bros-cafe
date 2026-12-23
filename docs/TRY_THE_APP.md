# Try the app yourself

About 45 minutes, on the laptop. Do the steps in order. These are test orders in a test database, so nothing here can harm the real café.

If something is wrong or confusing, write the **step number** and what you saw. A photo of the screen helps.

## Get ready

Use three separate windows, so three people can be signed in at the same time:

| Window | Sign in as |
|---|---|
| Edge | `cashier@test.local` |
| Edge, New InPrivate window | `kitchen@test.local` |
| Chrome | `manager@test.local`, and later `owner@test.local` |

The address in all three is `http://127.0.0.1:5000`. The passwords are in the file `.dev-accounts.local` in the project folder.

## A. Take an order (Cashier and Kitchen)

- [ ] **1.** Kitchen: open **Kitchen display** and press **Turn on sound**. Leave this window open.
- [ ] **2.** Cashier: open **POS**. Each item shows its price and whether it is veg or non-veg.
- [ ] **3.** Press a burger. In the cart, tick **Extra cheese**. The total goes up by ₹20.
- [ ] **4.** Press **+** and **−**. The total follows.
- [ ] **5.** Press **Place order** without choosing a place. It asks you to choose a table or takeaway.
- [ ] **6.** Choose **Table**, then **Table 2**, and press **Place order**. You get an order number.
- [ ] **7.** Kitchen: within about 5 seconds there is a sound and the order appears, with the table and the add-on.
- [ ] **8.** Kitchen: press **Accept**, **Start**, **Ready**, **Handed over**. The order moves to **Finished today**.

## B. Take the money (Cashier)

- [ ] **9.** In POS, press **Take payment for** your order.
- [ ] **10.** Change the amount to 50 and press **Cash received**. It says **Part paid**.
- [ ] **11.** Press **UPI received** for the rest. **Still to pay** is ₹0.
- [ ] **12.** Press **Print bill** and look at the preview, then cancel the printing. The address, phone and FSSAI number are missing because we don't have them yet.
- [ ] **13.** Open **Tables** and press **Clear table** for Table 2. It is free again.

## C. Mistakes and cancelling (Cashier, Kitchen and Manager)

- [ ] **14.** Cashier: place a **Takeaway** order. Press **Take payment for** it, then **Cancel order** before the kitchen accepts. It works, and the kitchen sees **Do not cook**.
- [ ] **15.** Cashier: place another takeaway order and take cash for it. Kitchen: press **Accept**. Cashier: open the order again from **Orders**. There is no **Cancel order** button now.
- [ ] **16.** Manager: open that order in **Orders** and press **Undo** next to the cash. It asks for a reason. The order is unpaid again.
- [ ] **17.** Cashier: open the order again and press **UPI received**.
- [ ] **18.** Manager: open the order again and press **Cancel order**. It asks for a reason and makes you confirm that you gave the money back.
- [ ] **19.** Cashier: place one more order and don't take money. It is listed in **Payments**.

## D. Change the menu (Manager and Cashier)

- [ ] **20.** Manager: open **Menu** and press **Available** next to an item, so it says **Sold out**. Cashier: leave **POS** and open it again. The item is gone.
- [ ] **21.** Manager: press **Sold out** to bring it back.
- [ ] **22.** Cashier: put an item in the cart, choose **Takeaway** and wait. Manager: press **Edit** on that item, change its price and press **Save**. Cashier: press **Place order**. It shows the new total before it sends anything.
- [ ] **23.** Manager: press **Add item** and make a new one. It appears when the cashier opens the POS again.
- [ ] **24.** Manager: edit your new item and press **Hide item**. It moves to **Hidden items** and leaves the POS.
- [ ] **25.** Manager: press **New add-on**, give it a price and choose where it is offered. Cashier: check it in the POS.

## E. End of the day (Owner)

In Chrome, sign out as manager and sign in as owner.

- [ ] **26.** **Overview** shows today's orders, what is still to cook, unpaid orders and the money kept.
- [ ] **27.** **Reports**: cash and UPI match what you recorded. Money you undid or gave back is under **Undone or returned**.
- [ ] **28.** **Things to check** lists the cancelled, undone and unpaid orders, with your reasons.
- [ ] **29.** Choose another day, then come back to today.
- [ ] **30.** **Audit log** shows what was done.

## F. Who may see what

- [ ] **31.** Cashier: there is no **Reports** in the menu. Type `http://127.0.0.1:5000/reports` in the address bar. It says **Access denied**.
- [ ] **32.** Kitchen: there is no POS, Orders or Payments, and no prices.

## Not built yet

- These pages only show a title or an example: **Pricing**, **Staff access**, **Business settings**, **Outlet access**, **My permissions**, **Station access**.
- Customers can't scan a code and order from their phone yet.
- Tables T1 to T4 are old test tables. They are out of service, so the POS doesn't show them.
