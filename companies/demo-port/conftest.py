"""Written by tools/published_copy/write_copy.py of katonic-agent-catalog. Do not edit it here.

Some of this company's tests check the agent packs of the catalogue against it. The packs are not in this
repository, so those tests are left out here. They run in the catalogue: https://github.com/katonic-dev/katonic-agent-catalog
"""

from pathlib import Path

HERE = Path(__file__).resolve().parent

# Files in which every test checks the packs, or which read a pack while they are imported.
collect_ignore = [
    "tests/test_guide_documents.py",
    "tests/test_workflow_steps.py",
    "tests/test_workflow_steps_berth_and_yard_plan_review.py",
    "tests/test_workflow_steps_carrier_invoice_audit.py",
    "tests/test_workflow_steps_cold_chain_excursion_review.py",
    "tests/test_workflow_steps_container_release_check.py",
    "tests/test_workflow_steps_customs_hold_summary.py",
    "tests/test_workflow_steps_dangerous_goods_declaration_check.py",
    "tests/test_workflow_steps_demurrage_and_detention_review.py",
    "tests/test_workflow_steps_equipment_maintenance_due_check.py",
    "tests/test_workflow_steps_free_zone_stock_reconciliation.py",
    "tests/test_workflow_steps_import_declaration_check.py",
    "tests/test_workflow_steps_proof_of_delivery_dispute_review.py",
    "tests/test_workflow_steps_route_cost_variance_review.py",
    "tests/test_workflow_steps_shipment_document_discrepancy_review.py",
    "tests/test_workflow_steps_shipment_exception_triage.py",
    "tests/test_workflow_steps_vessel_call_readiness.py",
    "tests/test_workflow_steps_warehouse_cycle_count_review.py"
]

# Tests that check the packs, in files whose other tests do not.
NEEDS_THE_PACKS = {
    "tests/test_agent_folders.py": [
        "test_a_does_not_say_phrase_is_not_in_the_tests_own_input",
        "test_a_tests_file_can_be_read_and_every_test_is_complete",
        "test_a_tool_a_test_names_is_one_the_agent_holds_or_a_held_change",
        "test_a_workflow_agent_has_a_workflow_file_and_no_other_agent_has_one",
        "test_a_workflow_file_wraps_its_agent_with_a_form_one_work_step_and_a_result",
        "test_a_workflow_of_fixed_steps_names_its_agent_its_folder_and_its_message",
        "test_an_agent_file_says_what_the_pack_fixes",
        "test_an_agent_lists_every_write_and_says_which_wait_for_a_person",
        "test_an_agent_names_only_operations_that_exist_in_a_system_it_lists",
        "test_every_folder_has_its_files",
        "test_no_agent_built_so_far_holds_a_change_that_waits",
        "test_the_index_links_every_folder_and_nothing_that_is_not_there",
        "test_the_instructions_do_not_use_a_tests_own_case_as_an_example",
        "test_the_instructions_name_no_tool_show_no_field_name_and_hold_no_secrecy_wording",
        "test_the_message_a_workflow_builds_is_a_message_the_tests_send"
    ],
    "tests/test_customs.py": [
        "test_every_case_of_the_area_file_is_in_the_scenarios_files"
    ],
    "tests/test_freight.py": [
        "test_every_case_of_the_area_file_is_in_the_scenarios_files"
    ],
    "tests/test_scenarios_page.py": [
        "test_every_case_of_a_built_area_is_on_the_page"
    ],
    "tests/test_workflow_steps_driver_hours_and_vehicle_check.py": [
        "test_dhv_a_clean_day_says_every_rule_is_met",
        "test_dhv_a_day_or_a_duty_record_the_system_does_not_hold_ends_at_the_read",
        "test_dhv_a_duty_record_reads_and_saves_its_whole_day",
        "test_dhv_a_message_without_one_readable_day_stops_first",
        "test_dhv_a_read_that_disagrees_with_itself_stops",
        "test_dhv_a_run_passes_the_checks_of_its_test",
        "test_dhv_another_day_than_the_one_asked_for_stops",
        "test_dhv_each_safety_point_not_met_is_named_to_act_on_first_and_a_gap_is_a_question",
        "test_dhv_every_row_is_a_measure_of_the_system_word_for_word",
        "test_dhv_no_reply_is_written_when_the_saved_draft_is_not_the_one_built",
        "test_dhv_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_dhv_the_first_step_reads_the_day_in_every_shape"
    ],
    "tests/test_written_tests_and_argument_text.py": [
        "test_every_written_test_fails_an_agent_that_does_nothing"
    ]
}


def pytest_collection_modifyitems(config, items):
    left = []
    for item in items:
        try:
            file = Path(str(item.path)).resolve().relative_to(HERE).as_posix()
        except ValueError:
            continue  # a test of another folder
        name = getattr(item, "originalname", None) or item.name.split("[")[0]
        if name in NEEDS_THE_PACKS.get(file, ()):
            left.append(item)
    if left:
        config.hook.pytest_deselected(items=left)
        items[:] = [item for item in items if item not in left]
