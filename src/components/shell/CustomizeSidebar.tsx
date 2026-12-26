import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, RotateCcw } from "lucide-react";
import { ModalFrame, Segments, Toggle } from "@/components/ui/Controls";
import { useSettings, setPrefs } from "@/stores/settings";
import { ui } from "@/stores/ui";
import type { NavId } from "@/lib/types";
import { initialPrefs } from "@/data/catalog";
import { navItems } from "./navigation";

function SortableNav({ id }: { id: NavId }) {
  const hidden = useSettings((p) => p.navHidden);
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id });
  const { name, icon: Icon } = navItems[id];
  return (
    <li
      className="sortable-nav row"
      ref={setNodeRef}
      data-dragging={isDragging}
      style={{ transform: CSS.Transform.toString(transform), transition }}
    >
      <button
        className="icon-btn drag-grip"
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        aria-label={"调整" + name + "顺序"}
      >
        <GripVertical size={16} />
      </button>
      <Icon size={17} />
      <span className="flex-one">{name}</span>
      <Toggle
        label={"显示" + name}
        value={!hidden.includes(id)}
        onChange={(visible) =>
          setPrefs({ navHidden: visible ? hidden.filter((v) => v !== id) : [...hidden, id] })
        }
      />
    </li>
  );
}

export default function CustomizeSidebar() {
  const { historyMarks, navOrder } = useSettings();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  function reset() {
    const { navOrder, navHidden, historyMarks } = initialPrefs;
    setPrefs({ navOrder, navHidden, historyMarks, sidebarWidth: initialPrefs.sidebarWidth });
  }
  return (
    <ModalFrame
      title="自定义侧边栏"
      onClose={() => ui.show(null)}
      autoFocus={false}
      className="customize-nav"
    >
      <div className="modal-body">
        <div className="row spread">
          <span>话题图标</span>
          <Segments
            value={historyMarks}
            label="话题图标"
            items={[
              ["emoji", "主题"],
              ["model", "模型"],
              ["none", "不显示"],
            ]}
            onChange={(historyMarks) => setPrefs({ historyMarks })}
          />
        </div>
        <div className="nav-order-label">常用入口</div>
        <span className="caption">拖动手柄调整顺序。关闭的入口会收进「更多」。</span>
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={({ active, over }) => {
            if (over && over.id !== active.id)
              setPrefs({
                navOrder: arrayMove(
                  navOrder,
                  navOrder.indexOf(active.id as NavId),
                  navOrder.indexOf(over.id as NavId),
                ),
              });
          }}
        >
          <SortableContext items={navOrder} strategy={verticalListSortingStrategy}>
            <ol>
              {navOrder.map((id) => (
                <SortableNav key={id} id={id} />
              ))}
            </ol>
          </SortableContext>
        </DndContext>
      </div>
      <div className="modal-footer">
        <button className="plain-btn" onClick={reset}>
          <RotateCcw size={15} />
          恢复默认
        </button>
        <span className="flex-one" />
        <button className="btn primary" onClick={() => ui.show(null)}>
          完成
        </button>
      </div>
    </ModalFrame>
  );
}
