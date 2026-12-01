import {Home, List, Users} from 'lucide-react';

type SearchTab = 'home' | 'roommate' | 'list';

interface SearchTabsProps {
    activeTab: SearchTab;
    onChange: (tab: SearchTab) => void;
    labels:{
        home: string;
        roommate: string;
        list: string;
    };
}

export const  SearchTabs = ({
    activeTab,
    onChange,
    labels,
}: SearchTabsProps) => {
    const tabs = [{
        id : 'home' as const,
        label: labels.home,
        icon: Home,
    },
    {
        id : 'roommate' as const,
        label: labels.roommate,
        icon: Users,
    },
    {
        id : 'list' as const,
        label: labels.list,
        icon: List,
    }
];

    return (
        <div className='flex gap-1.5 px-2'>
            {tabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                    <button key={tab.id} onClick={() => onChange(tab.id)} className={
                        `group px-4 py-2.5 rounded-t-xl text-xs font-black transition-all duration-300 hover:scale-102
                        hover:-translate-y-0.5 cursor-pointer flex flex-[0.5] items-center gap-2 
                        ${isActive ? 'bg-white text-gray-900 shadow-sm border-x border-gray-200/60' : 
                            'bg-white/40 text-gray-500 hover:text-white hover:bg-(--color-accent)'
                        }
                        ` }
                    >
                    <Icon size={16} className={isActive ? 'text-sky-500' : 'text-sky-500 group-hover:text-white'} />
                    {tab.label}
                    </button>
                );
            })}
        </div>
    );
};