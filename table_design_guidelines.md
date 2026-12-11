# ๐จ เนเธเธงเธ—เธฒเธเธเธฒเธฃเธญเธญเธเนเธเธเธ•เธฒเธฃเธฒเธเนเธซเนเน€เธเนเธฒเนเธเธเนเธฒเธข

## ๐“ เธซเธฅเธฑเธเธเธฒเธฃเธเธทเนเธเธเธฒเธ

### 1. **เนเธเธฃเธเธชเธฃเนเธฒเธเธ•เธฒเธฃเธฒเธ (Table Structure)**

#### โ… เธเธงเธฃเธ—เธณ:
- **Header เธเธฑเธ”เน€เธเธ**: เนเธเน font-weight 600-700, เธชเธตเธ—เธตเนเนเธ•เธเธ•เนเธฒเธเธเธฒเธ body
- **Alignment เธ—เธตเนเน€เธซเธกเธฒเธฐเธชเธก**:
  - เธ•เธฑเธงเน€เธฅเธ โ’ `text-right` (เธเธดเธ”เธเธงเธฒ)
  - เธเนเธญเธเธงเธฒเธก โ’ `text-left` (เธเธดเธ”เธเนเธฒเธข)
  - เธงเธฑเธเธ—เธตเน/เน€เธงเธฅเธฒ โ’ `text-left` เธซเธฃเธทเธญ `text-center`
  - Status/Badge โ’ `text-center`
- **Column Width**: เธเธณเธซเธเธ”เธเธงเธฒเธกเธเธงเนเธฒเธเธ—เธตเนเน€เธซเธกเธฒเธฐเธชเธก เนเธกเนเนเธซเนเนเธเธเน€เธเธดเธเนเธ
- **Row Height**: เนเธเน `py-3` เธซเธฃเธทเธญ `py-4` เน€เธเธทเนเธญเนเธซเนเธญเนเธฒเธเธเนเธฒเธข

#### โ เนเธกเนเธเธงเธฃเธ—เธณ:
- เนเธเน font size เน€เธฅเนเธเน€เธเธดเธเนเธ (< 12px)
- เธเธฑเธ” alignment เนเธกเนเธชเธกเนเธณเน€เธชเธกเธญ
- Column เนเธเธเน€เธเธดเธเนเธเธเธเธเนเธญเธเธงเธฒเธกเธ•เธฑเธ”

---

### 2. **Visual Hierarchy (เธฅเธณเธ”เธฑเธเธเธงเธฒเธกเธชเธณเธเธฑเธ)**

#### โ… เธเธงเธฃเธ—เธณ:
```tsx
// เธ•เธฑเธงเธญเธขเนเธฒเธ: Header เธ—เธตเนเธเธฑเธ”เน€เธเธ
<TableHeader>
  <TableRow className="bg-muted/50 hover:bg-muted/50">
    <TableHead className="font-semibold text-sm">เธเธทเนเธญ</TableHead>
    <TableHead className="font-semibold text-sm text-right">เธขเธญเธ”เนเธ—เธ</TableHead>
  </TableRow>
</TableHeader>

// Body เธ—เธตเนเธญเนเธฒเธเธเนเธฒเธข
<TableBody>
  <TableRow className="hover:bg-muted/30">
    <TableCell className="font-medium">เธชเธกเธฒเธเธดเธ A</TableCell>
    <TableCell className="text-right font-mono">1,234.56</TableCell>
  </TableRow>
</TableBody>
```

#### โ เนเธกเนเธเธงเธฃเธ—เธณ:
- Header เธเธฑเธ Body เธ”เธนเน€เธซเธกเธทเธญเธเธเธฑเธ
- เนเธกเนเธกเธต hover state
- เนเธเนเธชเธตเน€เธ”เธตเธขเธงเธเธฑเธเธซเธกเธ”

---

### 3. **Zebra Stripping (เนเธ–เธเธชเธฅเธฑเธเธชเธต)**

#### โ… เธเธงเธฃเธ—เธณ:
```tsx
<TableBody>
  {data.map((item, index) => (
    <TableRow 
      key={item.id}
      className={cn(
        "hover:bg-muted/50",
        index % 2 === 0 ? "bg-background" : "bg-muted/20"
      )}
    >
      {/* cells */}
    </TableRow>
  ))}
</TableBody>
```

**เธเธฃเธฐเนเธขเธเธเน**: เธเนเธงเธขเนเธซเนเธ•เธฒเธกเนเธ–เธงเนเธ”เนเธเนเธฒเธขเธเธถเนเธ เนเธ”เธขเน€เธเธเธฒเธฐเธ•เธฒเธฃเธฒเธเธ—เธตเนเธกเธตเธเนเธญเธกเธนเธฅเน€เธขเธญเธฐ

---

### 4. **เธเธฒเธฃเนเธชเธ”เธเธ•เธฑเธงเน€เธฅเธ (Number Formatting)**

#### โ… เธเธงเธฃเธ—เธณ:
```tsx
// เนเธเน Intl.NumberFormat เธชเธณเธซเธฃเธฑเธเธ•เธฑเธงเน€เธฅเธ
const formatNumber = (num: number) => {
  return new Intl.NumberFormat("th-TH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
};

// เนเธเน font-mono เธชเธณเธซเธฃเธฑเธเธ•เธฑเธงเน€เธฅเธเน€เธเธทเนเธญเนเธซเนเธญเนเธฒเธเธเนเธฒเธข
<TableCell className="text-right font-mono tabular-nums">
  {formatNumber(amount)}
</TableCell>
```

**เธเธฃเธฐเนเธขเธเธเน**:
- เธ•เธฑเธงเน€เธฅเธเน€เธฃเธตเธขเธเธ•เธฑเธงเนเธ”เนเธชเธงเธขเธเธฒเธก
- เธญเนเธฒเธเธเนเธฒเธขเธเธถเนเธ
- เนเธชเธ”เธเธ—เธจเธเธดเธขเธกเธชเธกเนเธณเน€เธชเธกเธญ

---

### 5. **Status & Badge (เธชเธ–เธฒเธเธฐ)**

#### โ… เธเธงเธฃเธ—เธณ:
```tsx
// เนเธเน Badge เธเธฃเนเธญเธกเธชเธตเธ—เธตเนเธชเธทเนเธญเธเธงเธฒเธกเธซเธกเธฒเธข
<TableCell>
  <Badge 
    variant={status === "active" ? "default" : "secondary"}
    className={cn(
      status === "active" && "bg-green-500/10 text-green-700 dark:text-green-400",
      status === "inactive" && "bg-red-500/10 text-red-700 dark:text-red-400"
    )}
  >
    {status === "active" ? "เนเธเนเธเธฒเธ" : "เธฃเธฐเธเธฑเธ"}
  </Badge>
</TableCell>
```

**เธชเธตเธ—เธตเนเนเธเธฐเธเธณ**:
- ๐ข เน€เธเธตเธขเธง = เธชเธณเน€เธฃเนเธ, เนเธเนเธเธฒเธ, เธเธณเนเธฃ
- ๐”ด เนเธ”เธ = เธเธดเธ”เธเธฅเธฒเธ”, เธฃเธฐเธเธฑเธ, เธเธฒเธ”เธ—เธธเธ
- ๐ก เน€เธซเธฅเธทเธญเธ = เธฃเธญ, เธเธณเธฅเธฑเธเธ”เธณเน€เธเธดเธเธเธฒเธฃ
- ๐”ต เธเนเธณเน€เธเธดเธ = เธเนเธญเธกเธนเธฅ, เธฃเธญเธ•เธฃเธงเธเธชเธญเธ

---

### 6. **Empty State (เน€เธกเธทเนเธญเนเธกเนเธกเธตเธเนเธญเธกเธนเธฅ)**

#### โ… เธเธงเธฃเธ—เธณ:
```tsx
{data.length === 0 ? (
  <TableRow>
    <TableCell colSpan={columns.length} className="text-center py-12">
      <div className="flex flex-col items-center gap-3">
        <FileText className="h-12 w-12 text-muted-foreground/30" />
        <p className="text-muted-foreground">เธขเธฑเธเนเธกเนเธกเธตเธเนเธญเธกเธนเธฅ</p>
      </div>
    </TableCell>
  </TableRow>
) : (
  // render data
)}
```

---

### 7. **Loading State (เธเธ“เธฐเนเธซเธฅเธ”)**

#### โ… เธเธงเธฃเธ—เธณ:
```tsx
{isLoading ? (
  <TableBody>
    {[1, 2, 3, 4, 5].map((i) => (
      <TableRow key={i}>
        {columns.map((_, j) => (
          <TableCell key={j}>
            <Skeleton className="h-4 w-full" />
          </TableCell>
        ))}
      </TableRow>
    ))}
  </TableBody>
) : (
  // render actual data
)}
```

---

### 8. **Sorting & Filtering (เน€เธฃเธตเธขเธเธฅเธณเธ”เธฑเธเนเธฅเธฐเธเธฃเธญเธ)**

#### โ… เธเธงเธฃเธ—เธณ:
```tsx
<TableHead>
  <Button
    variant="ghost"
    size="sm"
    className="h-8 gap-2"
    onClick={() => handleSort("amount")}
  >
    เธขเธญเธ”เนเธ—เธ
    <ArrowUpDown className="h-3 w-3" />
  </Button>
</TableHead>
```

**เนเธเธฐเธเธณ**: 
- เนเธเน icon (โ‘โ“) เนเธชเธ”เธเธชเธ–เธฒเธเธฐเธเธฒเธฃเน€เธฃเธตเธขเธ
- เนเธเน tooltip เธญเธเธดเธเธฒเธขเธเธฒเธฃเน€เธฃเธตเธขเธ
- เน€เธเนเธ state เธเธฒเธฃเน€เธฃเธตเธขเธเนเธงเนเนเธ URL เธซเธฃเธทเธญ state

---

### 9. **Responsive Design (เธฃเธญเธเธฃเธฑเธเธซเธฅเธฒเธขเธเธเธฒเธ”เธซเธเนเธฒเธเธญ)**

#### โ… เธเธงเธฃเธ—เธณ:
```tsx
// เนเธเน ScrollArea เธชเธณเธซเธฃเธฑเธเธ•เธฒเธฃเธฒเธเธ—เธตเนเธเธงเนเธฒเธ
<ScrollArea className="w-full">
  <Table>
    {/* table content */}
  </Table>
  <ScrollBar orientation="horizontal" />
</ScrollArea>

// เธซเธฃเธทเธญเนเธเน Card wrapper
<Card>
  <CardContent className="p-0">
    <div className="overflow-x-auto">
      <Table>
        {/* table content */}
      </Table>
    </div>
  </CardContent>
</Card>
```

**เธชเธณเธซเธฃเธฑเธ Mobile**:
- เธเนเธญเธ column เธ—เธตเนเนเธกเนเธชเธณเธเธฑเธ
- เนเธเน responsive table เธซเธฃเธทเธญ card layout
- เนเธเน sticky header

---

### 10. **Action Buttons (เธเธธเนเธกเธ”เธณเน€เธเธดเธเธเธฒเธฃ)**

#### โ… เธเธงเธฃเธ—เธณ:
```tsx
<TableCell>
  <DropdownMenu>
    <DropdownMenuTrigger asChild>
      <Button variant="ghost" size="sm">
        <MoreVertical className="h-4 w-4" />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end">
      <DropdownMenuItem onClick={() => handleEdit(item)}>
        <Edit className="mr-2 h-4 w-4" />
        เนเธเนเนเธ
      </DropdownMenuItem>
      <DropdownMenuItem onClick={() => handleDelete(item)}>
        <Trash2 className="mr-2 h-4 w-4" />
        เธฅเธ
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
</TableCell>
```

**เนเธเธฐเธเธณ**:
- เนเธเน icon button เนเธ—เธ text button เน€เธเธทเนเธญเธเธฃเธฐเธซเธขเธฑเธ”เธเธทเนเธเธ—เธตเน
- เนเธเน DropdownMenu เธชเธณเธซเธฃเธฑเธ action เธซเธฅเธฒเธขเน เธญเธขเนเธฒเธ
- เนเธเน confirmation dialog เธชเธณเธซเธฃเธฑเธ action เธ—เธตเนเธชเธณเธเธฑเธ (เน€เธเนเธ เธฅเธ)

---

### 11. **Pagination (เธเธฒเธฃเนเธเนเธเธซเธเนเธฒ)**

#### โ… เธเธงเธฃเธ—เธณ:
```tsx
<div className="flex items-center justify-between px-4 py-3">
  <div className="text-sm text-muted-foreground">
    เนเธชเธ”เธ {start} - {end} เธเธฒเธ {total} เธฃเธฒเธขเธเธฒเธฃ
  </div>
  <Pagination>
    <PaginationContent>
      <PaginationItem>
        <PaginationPrevious onClick={() => handlePageChange(page - 1)} />
      </PaginationItem>
      <PaginationItem>
        <span className="px-2">เธซเธเนเธฒ {page} / {totalPages}</span>
      </PaginationItem>
      <PaginationItem>
        <PaginationNext onClick={() => handlePageChange(page + 1)} />
      </PaginationItem>
    </PaginationContent>
  </Pagination>
</div>
```

---

### 12. **Color Coding (เธเธฒเธฃเนเธเนเธชเธต)**

#### โ… เธเธงเธฃเธ—เธณ:
```tsx
// เนเธเนเธชเธตเธ•เธฒเธกเธเธงเธฒเธกเธซเธกเธฒเธข
<TableCell className={cn(
  "text-right font-mono",
  amount > 0 && "text-green-600 dark:text-green-400",
  amount < 0 && "text-red-600 dark:text-red-400",
  amount === 0 && "text-muted-foreground"
)}>
  {amount > 0 && "+"}
  {formatNumber(amount)}
</TableCell>
```

**เธ•เธฑเธงเธญเธขเนเธฒเธเธเธฒเธฃเนเธเนเธเธฒเธ**:
- **เธเธณเนเธฃ/เธเธฒเธ”เธ—เธธเธ**: เน€เธเธตเธขเธง = เธเธณเนเธฃ, เนเธ”เธ = เธเธฒเธ”เธ—เธธเธ
- **เธชเธ–เธฒเธเธฐ**: เน€เธเธตเธขเธง = เธชเธณเน€เธฃเนเธ, เนเธ”เธ = เธเธดเธ”เธเธฅเธฒเธ”, เน€เธซเธฅเธทเธญเธ = เธฃเธญ
- **เธเธงเธฒเธกเธชเธณเธเธฑเธ**: เนเธเนเธชเธตเน€เธเนเธกเธเธถเนเธเธชเธณเธซเธฃเธฑเธเธเนเธญเธกเธนเธฅเธชเธณเธเธฑเธ

---

### 13. **Tooltip & Help Text (เธเธณเธญเธเธดเธเธฒเธข)**

#### โ… เธเธงเธฃเธ—เธณ:
```tsx
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

<TooltipProvider>
  <Tooltip>
    <TooltipTrigger asChild>
      <TableHead>
        เธขเธญเธ”เธ–เธทเธญเธชเธนเน
        <HelpCircle className="ml-1 h-3 w-3 text-muted-foreground" />
      </TableHead>
    </TooltipTrigger>
    <TooltipContent>
      <p>เธขเธญเธ”เธ—เธตเนเธเธธเธ“เธฃเธฑเธเธชเธนเนเธเธฃเธดเธ เธซเธฅเธฑเธเธซเธฑเธเธชเนเธงเธเธ—เธตเนเธชเนเธเธ•เนเธญเนเธซเนเธซเธฑเธงเธชเธฒเธข</p>
    </TooltipContent>
  </Tooltip>
</TooltipProvider>
```

---

### 14. **Grouping & Summary (เธเธฑเธ”เธเธฅเธธเนเธกเนเธฅเธฐเธชเธฃเธธเธ)**

#### โ… เธเธงเธฃเธ—เธณ:
```tsx
// เธชเธฃเธธเธเธขเธญเธ”เธฃเธงเธกเธ—เธตเน footer
<TableFooter>
  <TableRow className="bg-muted/50 font-semibold">
    <TableCell colSpan={3}>เธฃเธงเธก</TableCell>
    <TableCell className="text-right font-mono">
      {formatNumber(totalAmount)}
    </TableCell>
  </TableRow>
</TableFooter>
```

---

## ๐“ เธ•เธฑเธงเธญเธขเนเธฒเธเธ•เธฒเธฃเธฒเธเธ—เธตเนเธ”เธต

### เธ•เธฒเธฃเธฒเธเธฃเธฒเธขเธเธฒเธเธเธฒเธฃเนเธ—เธ (Bet Reports)
```tsx
<Table>
  <TableHeader>
    <TableRow className="bg-muted/50">
      <TableHead className="w-[100px]">เธซเธงเธข</TableHead>
      <TableHead className="w-[120px]">เธเธฃเธฐเน€เธ เธ—</TableHead>
      <TableHead className="w-[100px]">เธซเธกเธฒเธขเน€เธฅเธ</TableHead>
      <TableHead className="text-right w-[120px]">เธขเธญเธ”เนเธ—เธ</TableHead>
      <TableHead className="text-right w-[120px]">เธขเธญเธ”เธ–เธนเธเธฃเธฒเธเธงเธฑเธฅ</TableHead>
      <TableHead className="text-right w-[120px]">เธเธณเนเธฃ/เธเธฒเธ”เธ—เธธเธ</TableHead>
    </TableRow>
  </TableHeader>
  <TableBody>
    {data.map((item, index) => (
      <TableRow 
        key={item.id}
        className={cn(
          "hover:bg-muted/30",
          index % 2 === 0 && "bg-muted/10"
        )}
      >
        <TableCell>
          <div className="flex items-center gap-2">
            <LotteryFlag lottery={item.lottery} />
            <span className="font-medium">{item.lottery.name}</span>
          </div>
        </TableCell>
        <TableCell>
          <Badge variant="outline">{BET_TYPE_NAMES[item.betType]}</Badge>
        </TableCell>
        <TableCell className="font-mono">{item.number}</TableCell>
        <TableCell className="text-right font-mono tabular-nums">
          {formatNumber(item.amount)}
        </TableCell>
        <TableCell className="text-right font-mono tabular-nums">
          {formatNumber(item.winAmount)}
        </TableCell>
        <TableCell className={cn(
          "text-right font-mono tabular-nums font-semibold",
          item.profit >= 0 
            ? "text-green-600 dark:text-green-400" 
            : "text-red-600 dark:text-red-400"
        )}>
          {item.profit >= 0 ? "+" : ""}
          {formatNumber(item.profit)}
        </TableCell>
      </TableRow>
    ))}
  </TableBody>
</Table>
```

---

## ๐ฏ Checklist เธชเธณเธซเธฃเธฑเธเธ•เธฒเธฃเธฒเธเธ—เธตเนเธ”เธต

- [ ] Header เธเธฑเธ”เน€เธเธเนเธฅเธฐเธญเนเธฒเธเธเนเธฒเธข
- [ ] Alignment เธ–เธนเธเธ•เนเธญเธ (เธ•เธฑเธงเน€เธฅเธเธเธดเธ”เธเธงเธฒ, เธเนเธญเธเธงเธฒเธกเธเธดเธ”เธเนเธฒเธข)
- [ ] เธกเธต Zebra striping เธซเธฃเธทเธญ hover state
- [ ] เธ•เธฑเธงเน€เธฅเธเนเธเน font-mono เนเธฅเธฐ format เธ–เธนเธเธ•เนเธญเธ
- [ ] Status/Badge เนเธเนเธชเธตเธ—เธตเนเธชเธทเนเธญเธเธงเธฒเธกเธซเธกเธฒเธข
- [ ] เธกเธต Empty state เน€เธกเธทเนเธญเนเธกเนเธกเธตเธเนเธญเธกเธนเธฅ
- [ ] เธกเธต Loading state เธเธ“เธฐเนเธซเธฅเธ”
- [ ] เธฃเธญเธเธฃเธฑเธ Responsive (scroll horizontal เธเธ mobile)
- [ ] เธกเธต Pagination เธ–เนเธฒเธเนเธญเธกเธนเธฅเน€เธขเธญเธฐ
- [ ] Action buttons เนเธเนเธเธฒเธเธเนเธฒเธข
- [ ] เนเธเนเธชเธตเธ•เธฒเธกเธเธงเธฒเธกเธซเธกเธฒเธข (เน€เธเธตเธขเธง=เธ”เธต, เนเธ”เธ=เนเธกเนเธ”เธต)
- [ ] เธกเธต Tooltip เธชเธณเธซเธฃเธฑเธเธเธณเธญเธเธดเธเธฒเธข
- [ ] เธกเธต Summary/Total เธ—เธตเน footer (เธ–เนเธฒเธเธณเน€เธเนเธ)

---

## ๐’ก Tips เน€เธเธดเนเธกเน€เธ•เธดเธก

1. **Performance**: เนเธเน Virtual Scrolling เธชเธณเธซเธฃเธฑเธเธ•เธฒเธฃเธฒเธเธ—เธตเนเธกเธตเธเนเธญเธกเธนเธฅเน€เธขเธญเธฐเธกเธฒเธ (> 1000 rows)
2. **Accessibility**: เนเธเน `aria-label` เนเธฅเธฐ semantic HTML
3. **Dark Mode**: เธ•เธฃเธงเธเธชเธญเธเนเธซเนเธชเธตเธญเนเธฒเธเธเนเธฒเธขเธ—เธฑเนเธ light เนเธฅเธฐ dark mode
4. **Export**: เน€เธเธดเนเธกเธเธธเนเธก Export (CSV/Excel) เธชเธณเธซเธฃเธฑเธเธ•เธฒเธฃเธฒเธเธฃเธฒเธขเธเธฒเธ
5. **Print**: เนเธเน CSS `@media print` เน€เธเธทเนเธญเธเธฃเธฑเธเนเธ•เนเธเธ•เธฒเธฃเธฒเธเธชเธณเธซเธฃเธฑเธเธเธดเธกเธเน

---

## ๐“ เธ•เธฑเธงเธญเธขเนเธฒเธ Component เธ—เธตเนเธ”เธต

เธ”เธนเธ•เธฑเธงเธญเธขเนเธฒเธเธเธฒเธ:
- `client/src/pages/Reports.tsx` - เธ•เธฒเธฃเธฒเธเธฃเธฒเธขเธเธฒเธเธชเธฃเธธเธ 7 เธเธญเธฅเธฑเธกเธเน
- `client/src/pages/BetReports.tsx` - เธ•เธฒเธฃเธฒเธเธฃเธฒเธขเธเธฒเธเธเธฒเธฃเนเธ—เธ
- `client/src/pages/Members.tsx` - เธ•เธฒเธฃเธฒเธเธชเธกเธฒเธเธดเธ
- `client/src/pages/AllBills.tsx` - เธ•เธฒเธฃเธฒเธเธเธดเธฅ


