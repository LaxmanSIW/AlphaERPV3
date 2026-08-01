// categories.tsx
import { useState } from "react";
import { Plus, Search, Pencil, Trash2, FolderTree } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { trpc } from "@/providers/trpc";
import { useToast } from "@/hooks/use-toast";
import { useTableState } from "@/hooks/useTableState";
import { SortableHeader } from "@/components/SortableHeader";

interface CategoryFormData {
  name: string;
}

const emptyForm: CategoryFormData = {
  name: "",
};

export default function Categories() {
  const { toast } = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<CategoryFormData>({ ...emptyForm });

  const utils = trpc.useUtils();
  const { data, isLoading } = trpc.category.list.useQuery();

  const table = useTableState({
    data: data?.categories || [],
    searchFields: ["name"],
    defaultSortKey: "name",
    defaultSortDirection: "asc",
  });

  const createMutation = trpc.category.create.useMutation({
    onSuccess: () => {
      utils.category.list.invalidate();
      toast({ title: "Success", description: "Category created successfully" });
      setModalOpen(false);
      setForm({ ...emptyForm });
    },
    onError: (err) => toast({ title: "Error", description: err.message, variant: "destructive" }),
  });

  const updateMutation = trpc.category.update.useMutation({
    onSuccess: () => {
      utils.category.list.invalidate();
      toast({ title: "Success", description: "Category updated successfully" });
      setModalOpen(false);
      setEditingId(null);
      setForm({ ...emptyForm });
    },
    onError: (err) => toast({ title: "Error", description: err.message, variant: "destructive" }),
  });

  const deleteMutation = trpc.category.delete.useMutation({
    onSuccess: () => {
      utils.category.list.invalidate();
      toast({ title: "Success", description: "Category deleted successfully" });
    },
    onError: (err) => toast({ title: "Error", description: err.message, variant: "destructive" }),
  });

  const openEdit = (category: any) => {
    setEditingId(category.id);
    setForm({
      name: category.name,
    });
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast({ title: "Validation Error", description: "Category name is required", variant: "destructive" });
      return;
    }

    if (editingId) {
      updateMutation.mutate({ id: editingId, ...form });
    } else {
      createMutation.mutate(form);
    }
  };

  const handleDelete = (id: number) => {
    if (confirm("Are you sure you want to delete this category? Items in this category will become uncategorized.")) {
      deleteMutation.mutate({ id });
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#1e2a4a] flex items-center gap-2">
            <FolderTree className="w-6 h-6 text-[#c4703f]" /> Item Categories
          </h1>
          <p className="text-[#6b7280] text-sm">Manage product categories for matrix reporting.</p>
        </div>
        <Button
          onClick={() => {
            setEditingId(null);
            setForm({ ...emptyForm });
            setModalOpen(true);
          }}
          className="bg-[#c4703f] hover:bg-[#b05e2f] text-white self-end sm:self-auto"
        >
          <Plus className="w-4 h-4 mr-1.5" /> New Category
        </Button>
      </div>

      {/* Main Card */}
      <Card className="border-none shadow-sm bg-white overflow-hidden rounded-xl">
        <CardContent className="p-0">
          {/* Filters Bar */}
          <div className="p-4 border-b border-[#ebdcc5]/40 bg-[#fbfaf7] flex flex-col sm:flex-row gap-3 items-center justify-between">
            <div className="relative w-full sm:max-w-xs">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <Input
                placeholder="Search by category name..."
                value={table.search}
                onChange={(e) => table.setSearch(e.target.value)}
                className="pl-9 bg-white border-[#dfd5c6] focus-visible:ring-[#c4703f]"
              />
            </div>
            <div className="text-xs text-gray-500 font-mono">
              Total Categories: {table.totalFiltered}
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#f0e8dc] text-[#1e2a4a] text-xs uppercase font-semibold">
                  <SortableHeader
                    label="Category Name"
                    sortKey="name"
                    currentSortKey={table.sortConfig?.key as string}
                    sortDirection={table.sortConfig?.direction || null}
                    onSort={table.handleSort}
                  />
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ebdcc5]/20 text-sm">
                {isLoading ? (
                  <tr>
                    <td colSpan={2} className="text-center py-8 text-gray-400">
                      Loading categories...
                    </td>
                  </tr>
                ) : table.filteredData.length === 0 ? (
                  <tr>
                    <td colSpan={2} className="text-center py-8 text-gray-400">
                      No categories found.
                    </td>
                  </tr>
                ) : (
                  table.filteredData.map((category: any) => (
                    <tr key={category.id} className="hover:bg-[#fbf9f5] transition-colors">
                      <td className="py-3.5 px-4 font-medium text-[#1e2a4a]">{category.name}</td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => openEdit(category)}
                            className="h-8 w-8 text-gray-500 hover:text-[#c4703f] hover:bg-orange-50"
                            title="Edit Category"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleDelete(category.id)}
                            className="h-8 w-8 text-gray-500 hover:text-red-600 hover:bg-red-50"
                            title="Delete Category"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Category Create/Edit Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="sm:max-w-md bg-[#fbfaf7]">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold text-[#1e2a4a]">
              {editingId ? "Edit Category" : "Create New Category"}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <Label htmlFor="name" className="text-[#1e2a4a]">Category Name</Label>
              <Input
                id="name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Trousers"
                required
                className="bg-white border-[#dfd5c6] focus-visible:ring-[#c4703f]"
              />
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
              <Button
                type="button"
                variant="outline"
                onClick={() => setModalOpen(false)}
                className="border-[#dfd5c6] hover:bg-gray-100 text-[#1e2a4a]"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                className="bg-[#c4703f] hover:bg-[#b05e2f] text-white"
                disabled={createMutation.isPending || updateMutation.isPending}
              >
                {createMutation.isPending || updateMutation.isPending ? "Saving..." : "Save Category"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}