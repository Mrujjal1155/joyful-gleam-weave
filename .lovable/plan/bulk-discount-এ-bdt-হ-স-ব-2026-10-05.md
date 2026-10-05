# Bulk discount-এ BDT হিসাব

## যা বদলাবে
- Admin-এর Bulk discount পেজে সক্রিয় BDT exchange rate লোড করা হবে।
- Normal price-এর USD অঙ্কের পাশেই আনুমানিক বাংলাদেশি টাকা দেখানো হবে।
- প্রতিটি slot-এর calculated per-account price এবং মোট মূল্যের পাশে BDT অঙ্ক দেখানো হবে।
- Flat price লিখতে থাকলে ইনপুটের নিচে সেই USD অঙ্কের BDT সমমানও সঙ্গে সঙ্গে দেখা যাবে।
- BDT rate না পাওয়া গেলে নিরাপদ fallback rate ব্যবহার হবে, যাতে পেজ বা Save বন্ধ না হয়।

## যাচাই
- TypeScript/build error নেই নিশ্চিত করা হবে।
- Desktop ও mobile-এ লম্বা হিসাব ভেঙে পড়ে এবং কোনো লেখা overlap করে না—এটি preview-তে যাচাই করা হবে।
