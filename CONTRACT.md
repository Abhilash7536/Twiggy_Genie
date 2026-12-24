# HTTP and tool contracts

The Express API and MCP server use the same commerce handlers. Schemas live in backend/tools.ts. The SDK handles MCP JSON-RPC on POST /mcp. The following shorthand describes the application routes and corresponding tool arguments.

```text
Profile fields city,diet,allergens:string[],budget:number,name?,address?,lat?,lng?.
POST /api/eval/token profile -> {token}; Bearer all other endpoints.
GET /api/profile -> {profile:Profile|null}, PUT /api/profile profile -> {profile}
GET /api/history -> {messages:[{role,text}]}, DELETE /api/history clears.
POST /api/tools/:name JSON input -> direct JSON output or HTTP 400 {error:string}
search_restaurants({query?,cuisine?,max_price?,min_rating?,max_eta?,min_spice?,max_spice?,diet?,allergens?,limit?,offset?}) -> {restaurants:Restaurant[],dishes:Dish[]} flat matching lists, default limit 20.
get_menu({restaurant_id}) -> {restaurant:Restaurant,dishes:Dish[]}
All restaurant/dish fields same as dataset except remove description, add eta_minutes and restaurant_name to dishes.
add_to_cart({dish_id,quantity?}), update_cart({dish_id,quantity}) (0 removes), clear_cart({}), view_cart({}) -> {items:(Dish & {dish_id,quantity})[],total:number,eta_minutes:number}
preview_order({}) -> same cart plus {confirmation_id,needs_extra_confirmation:boolean,expires_at}
place_order({confirmation_id,confirm_extra?:boolean}) -> if extra needed and first call return {requires_reconfirmation:true,confirmation_id,total} (new ID), then next call with new id + confirm_extra true returns Order. Regular call -> Order.
track_order({order_id?}), cancel_order({order_id}) -> Order {order_id,items:same as cart,total,status,created_at,eta_minutes}
list_orders({}) -> {orders:Order[]}
GET /api/tracking SSE data: Order each change (fetch Bearer)
POST /api/chat {message:string} -> SSE data: JSON each event {type:'tool',name,args,result} or {type:'text',text:delta} or {type:'error',error:string} or {type:'done', ...metrics}. End with double newline.
```

The server stores pending preview state per user. Chat sends tool traces, streamed text and usage events. A dedicated approval branch processes a new affirmative message only when the preceding assistant message requested confirmation.

Additional routes and tools

- swap_cart_item({dish_id,replacement_id}) atomically replaces an existing item from the same restaurant and preserves quantity.
- search_restaurants also accepts dish_ids (up to 100) for saved item lookups before pagination.
- POST /api/group accepts create, view, set, close and import actions. See backend/group.ts for the discriminated union.
- GET /api/weather returns current city weather or null. POST /api/lab accepts a demo token and one of list, search_restaurants, get_menu or view_cart as method.
- SSE profile events report city changes. Suggestions events carry filtered dishes. Clients display tool activity separately from recommendations.
